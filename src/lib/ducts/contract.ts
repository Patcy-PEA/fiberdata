import { fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { FieldErrors, ParsedRevision } from "@/lib/contracts/validate";
import type { TX } from "@/lib/db";
import { findDuctRoute, planDucts, subductCapacity, type DuctNeed, type RouteLite } from "./compute";
import { SUBDUCTS_PER_MAIN } from "./labels";
import { createMainDuct } from "./save";

/**
 * ท่อร้อยสายฝั่งสัญญา — เรียกใน auditedTransaction ด้วย tx เท่านั้น
 * รายการ CONDUIT ผูกจุดในทะเบียน (conduitRouteId); จำนวนท่อย่อยที่สัญญาขอ = แถว DuctBooking 1 แถวต่อท่อย่อยที่เช่า (ท่อย่อยไม่มีเลขให้ระบุ — subductId ว่างเสมอในระยะนี้)
 */

const loadLites = async (tx: TX): Promise<RouteLite[]> =>
  (await tx.conduitRoute.findMany({ where: { deletedAt: null }, select: { id: true, origin: true, destination: true, distanceKm: true, _count: { select: { mainDucts: true } } } })).map((r) => ({
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    distanceKm: r.distanceKm.toString(),
    mainDucts: r._count.mainDucts,
    regionCode: null,
  }));

/** จุดที่เลือกต้องมีอยู่ และจำนวนท่อย่อยต้องไม่เกินที่จุดมี (จุดใหม่ = 1 ท่อใหญ่ = 3 ท่อย่อย) — ตรวจก่อนเขียนอะไร */
export async function ductRouteErrors(tx: TX, rev: ParsedRevision): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  if (!rev.phases.some((p) => p.lines.some((l) => l.serviceType === "CONDUIT"))) return errors;
  const lites = await loadLites(tx);
  rev.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      if (l.serviceType !== "CONDUIT") return;
      const path = `phases.${pi}.lines.${li}`;
      const route = l.conduitRouteId ? lites.find((r) => r.id === l.conduitRouteId) : findDuctRoute(lites, l.origin, l.destination);
      if (l.conduitRouteId && !route) {
        errors[`${path}.conduitRouteId`] = "ไม่พบจุดท่อนี้ (อาจถูกลบ) — เลือกจุดใหม่";
        return;
      }
      const cap = route ? subductCapacity(route.mainDucts) : SUBDUCTS_PER_MAIN;
      if (Number(l.quantity) > cap) errors[`${path}.quantity`] = `จุดนี้มีท่อย่อย ${cap} ท่อ`;
    }),
  );
  return errors;
}

/**
 * รายการ CONDUIT ที่ยังไม่ผูกจุด → จับคู่จุดเดิม (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์); ไม่พบ → สร้างจุดใหม่ 1 ท่อใหญ่ + 3 ท่อย่อย
 * ต้องเรียกหลังตรวจข้อมูลผ่านแล้วเท่านั้น (ไม่สร้างจุดถ้าจะ return error)
 */
export async function resolveDuctRoutesTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string; source?: string }): Promise<ParsedRevision> {
  const todo = rev.phases.flatMap((p) => p.lines).filter((l) => l.serviceType === "CONDUIT" && !l.conduitRouteId);
  if (!todo.length) return rev;
  const lites = await loadLites(tx);
  const resolved = new Map<object, string>();
  for (const l of todo) {
    let hit = findDuctRoute(lites, l.origin, l.destination);
    if (!hit) {
      const created = await tx.conduitRoute.create({
        data: { origin: l.origin, destination: l.destination, distanceKm: l.distanceKm ?? "0", regionId: ctx.regionId, note: `สร้างจาก${ctx.source ?? "สัญญา"} ${ctx.contractNo} — รอข้อมูลจริง` },
        select: { id: true },
      });
      await createMainDuct(tx, created.id, 1);
      hit = { id: created.id, origin: l.origin, destination: l.destination, distanceKm: l.distanceKm ?? "0", mainDucts: 1, regionCode: null };
      lites.push(hit);
    }
    resolved.set(l, hit.id);
  }
  return { ...rev, phases: rev.phases.map((p) => ({ ...p, lines: p.lines.map((l) => (resolved.has(l) ? { ...l, conduitRouteId: resolved.get(l)! } : l)) })) };
}

/** คืน SubDuct เป็น "ว่าง" เมื่อไม่เหลือการจองอื่น */
async function freeIfUnbooked(tx: TX, subductIds: string[]) {
  for (const id of [...new Set(subductIds)]) if (!(await tx.ductBooking.count({ where: { subductId: id } }))) await tx.subDuct.update({ where: { id }, data: { status: "FREE" } });
}

/** ทำให้แถวจองของสัญญาตรงกับ needs: เพิ่ม = รอระบุ, ลด = ลบรอระบุก่อนแล้วคืนที่ระบุแล้ว */
export async function applyDucts(tx: TX, contractId: string, customerId: string, needs: DuctNeed[], startDate: Date) {
  const existing = await tx.ductBooking.findMany({ where: { contractId }, select: { id: true, routeId: true, subductId: true, serviceLineItemId: true } });
  const plan = planDucts(existing, needs);
  for (const x of plan.relink) await tx.ductBooking.update({ where: { id: x.id }, data: { serviceLineItemId: x.key } });
  for (const x of plan.createPending)
    for (let i = 0; i < x.count; i++) await tx.ductBooking.create({ data: { routeId: x.routeId, contractId, customerId, serviceLineItemId: x.key, subductId: null, startDate } });
  for (const id of plan.removePending) await tx.ductBooking.delete({ where: { id } });
  const freed: string[] = [];
  for (const id of plan.releaseAssigned) {
    const b = await tx.ductBooking.findUniqueOrThrow({ where: { id }, select: { subductId: true } });
    await tx.ductBooking.delete({ where: { id } });
    if (b.subductId) freed.push(b.subductId);
  }
  await freeIfUnbooked(tx, freed);
}

/**
 * วางแผนท่อใหม่ตามรายการ CONDUIT ของระยะที่มีผลในฉบับล่าสุด — เรียกหลังบันทึก/แก้ไข/ลบฉบับ และตอนกลับมาใช้งาน
 * (อ่านจากฐานข้อมูล จึงใช้ได้ทุกกรณีเหมือนกัน)
 */
export async function syncDuctsTx(tx: TX, contractId: string, today: string) {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      customerId: true,
      revisions: {
        orderBy: { revisionNo: "desc" },
        take: 1,
        select: {
          phases: {
            orderBy: { phaseNo: "asc" },
            select: { effectiveStart: true, effectiveEnd: true, lineItems: { where: { serviceType: "CONDUIT" }, select: { id: true, conduitRouteId: true, quantity: true } } },
          },
        },
      },
    },
  });
  if (!k) return;
  const phases = (k.revisions[0]?.phases ?? []).map((p) => ({ effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : "", effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : "", lines: p.lineItems }));
  const eff = phases[effectivePhaseIndex(phases, today)];
  const needs: DuctNeed[] = (eff?.lines ?? []).filter((l) => l.conduitRouteId).map((l) => ({ key: l.id, routeId: l.conduitRouteId!, count: Math.round(Number(l.quantity)) }));
  await applyDucts(tx, contractId, k.customerId, needs, new Date(`${eff?.effectiveStart || today}T00:00:00Z`));
}

/** ยกเลิกสัญญา: ลบแถวจองของสัญญา (ทั้งรอระบุและระบุแล้ว) แล้วคืนท่อย่อยที่ไม่เหลือการจอง */
export async function releaseDuctsTx(tx: TX, contractId: string) {
  const rows = await tx.ductBooking.findMany({ where: { contractId }, select: { id: true, subductId: true } });
  for (const b of rows) await tx.ductBooking.delete({ where: { id: b.id } });
  await freeIfUnbooked(tx, rows.map((b) => b.subductId).filter((x): x is string => !!x));
}
