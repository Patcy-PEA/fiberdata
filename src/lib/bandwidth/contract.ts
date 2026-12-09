import type { FieldErrors, ParsedRevision } from "@/lib/contracts/validate";
import type { TX } from "@/lib/db";
import { siteKey } from "@/lib/sites/validate";
import { siteKeyMap } from "./site-key-map";
import { findBandwidthRoute } from "./route-key";

/**
 * เส้นทาง Bandwidth ฝั่งสัญญา — เรียกใน auditedTransaction ด้วย tx เท่านั้น
 * รายการ BANDWIDTH ผูกเส้นทางในทะเบียน (bandwidthRouteId); ข้อความต้นทาง/ปลายทางของรายการคงเป็นภาพของสัญญา ไม่ตามชื่อเส้นทางที่แก้ภายหลัง
 */

/** bandwidthRouteId ที่ระบุต้องมีอยู่และไม่ถูกซ่อน — ตรวจก่อนเขียนอะไร */
export async function bandwidthRouteErrors(tx: TX, rev: ParsedRevision): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  const ids = [...new Set(rev.phases.flatMap((p) => p.lines.map((l) => (l.serviceType === "BANDWIDTH" ? l.bandwidthRouteId : null)).filter((x): x is string => !!x)))];
  if (!ids.length) return errors;
  const live = new Set((await tx.bandwidthRoute.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true } })).map((r) => r.id));
  rev.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      if (l.serviceType === "BANDWIDTH" && l.bandwidthRouteId && !live.has(l.bandwidthRouteId)) errors[`phases.${pi}.lines.${li}.bandwidthRouteId`] = "ไม่พบเส้นทางนี้ในทะเบียน (อาจถูกลบหรือซ่อนไปแล้ว) — เลือกเส้นทางใหม่";
    }),
  );
  return errors;
}

/**
 * รายการ BANDWIDTH ที่ยังไม่ผูกเส้นทาง → จับคู่เส้นเดิม (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์; เส้นที่ซ่อนถูกนำกลับมาใช้); ไม่พบ → สร้างเส้นใหม่
 * ต้องเรียกหลังตรวจข้อมูลผ่านแล้วเท่านั้น (ไม่สร้างเส้นถ้าจะ return error)
 */
export async function resolveBandwidthRoutesTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string; source?: string }): Promise<ParsedRevision> {
  const todo = rev.phases.flatMap((p) => p.lines).filter((l) => l.serviceType === "BANDWIDTH" && !l.bandwidthRouteId);
  if (!todo.length) return rev;
  const routes = await tx.bandwidthRoute.findMany({ select: { id: true, origin: true, destination: true, deletedAt: true } });
  const sites = await siteKeyMap(tx);
  const resolved = new Map<object, string>();
  for (const l of todo) {
    // เส้นที่ใช้อยู่ก่อน แล้วค่อยกู้เส้นที่ซ่อน (เหมือน createRouteTx)
    let hit = findBandwidthRoute(routes.filter((r) => !r.deletedAt), l.origin, l.destination) ?? findBandwidthRoute(routes.filter((r) => r.deletedAt), l.origin, l.destination);
    if (hit?.deletedAt) {
      await tx.bandwidthRoute.update({ where: { id: hit.id }, data: { deletedAt: null } });
      hit.deletedAt = null;
    }
    if (!hit) {
      const created = await tx.bandwidthRoute.create({
        data: {
          origin: l.origin,
          destination: l.destination,
          originSiteId: sites.get(siteKey(l.origin)) ?? null,
          destinationSiteId: l.destination ? (sites.get(siteKey(l.destination)) ?? null) : null,
          regionId: ctx.regionId,
          note: `สร้างจาก${ctx.source ?? "สัญญา"} ${ctx.contractNo}`,
        },
        select: { id: true },
      });
      hit = { id: created.id, origin: l.origin, destination: l.destination, deletedAt: null };
      routes.push(hit);
    }
    resolved.set(l, hit.id);
  }
  return { ...rev, phases: rev.phases.map((p) => ({ ...p, lines: p.lines.map((l) => (resolved.has(l) ? { ...l, bandwidthRouteId: resolved.get(l)! } : l)) })) };
}
