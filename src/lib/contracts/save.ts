import { fromDbDate, guaranteeAmount, type RevisionInput } from "@/lib/billing";
import { currentAudit } from "@/lib/audit/context";
import type { TX } from "@/lib/db";
import { createDocumentTx, type DocumentInputBase } from "@/lib/documents/save";

/** ไฟล์แนบของฉบับ — guaranteeIndex = ลำดับแถวหลักประกันของฉบับ (null/ไม่ส่ง = ไฟล์ของฉบับ) */
export type RevisionAttachment = DocumentInputBase & { guaranteeIndex?: number | null };
import { assertSafeKey, getStorage } from "@/lib/files/storage";
import { effectivePhaseIndex, planCores, type CoreNeed, type ExistingCore } from "./cores";
import { findSegment, NEW_SEGMENT_CORES, newSegmentCable, routeCoreOverflow, type SegmentLite } from "./routes";
import { contractValueWith, FIBER_TYPES, ROUTE_TYPES, type FieldErrors, type ParsedHeader, type ParsedLine, type ParsedRevision } from "./validate";
import { siteForLineTx } from "@/lib/sites/save";
import { bandwidthRouteErrors, resolveBandwidthRoutesTx } from "@/lib/bandwidth/contract";
import { ductRouteErrors, resolveDuctRoutesTx, syncDuctsTx } from "@/lib/ducts/contract";
import { FREED_CORE, reservationIdsOfCoresTx, syncReservationsTx } from "@/lib/reservations/save";

/**
 * เขียนสัญญา/การแก้ไขสัญญาใน transaction เดียว (เรียกภายใน auditedTransaction)
 * ทุกแถวสร้างด้วย create แยกทีละแถว (ไม่ใช้ nested create) เพื่อให้ audit log บันทึกครบทุกแถว
 */

type Out = { id: string; revisionNo?: number } | { errors: FieldErrors } | { message: string };

export const ATTACHMENT_MISSING = "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่";

/**
 * ไฟล์ที่อัปโหลดไว้ระหว่างกรอกฟอร์มต้องมีอยู่จริงใน storage (ตรวจก่อนเขียนแถวใด ๆ)
 * คืนข้อมูลไฟล์โดยใช้ชนิด/ขนาดตามที่เก็บจริง (ไม่เชื่อค่าจาก client) — ไม่พบ/key ไม่ปลอดภัย → null
 */
async function storedAttachment<T extends DocumentInputBase>(a: T): Promise<T | null> {
  try {
    assertSafeKey(a.key);
  } catch {
    return null;
  }
  const f = await getStorage().stat(a.key);
  return f ? { ...a, mimeType: f.mimeType, sizeBytes: f.size } : null;
}

export const ATTACHMENT_DUPLICATE = "ไฟล์นี้แนบซ้ำแล้ว";

/** ตรวจไฟล์แนบทุกไฟล์ — error ราย path "attachments.i" (ฟอร์มแสดงที่ไฟล์นั้น) */
async function storedAttachments<T extends DocumentInputBase>(list: T[]): Promise<{ files: T[]; errors: FieldErrors }> {
  const files: T[] = [];
  const errors: FieldErrors = {};
  const seen = new Set<string>();
  for (const [i, a] of list.entries()) {
    if (seen.has(a.key)) {
      errors[`attachments.${i}`] = ATTACHMENT_DUPLICATE;
      continue;
    }
    seen.add(a.key);
    const f = await storedAttachment(a);
    if (f) files.push(f);
    else errors[`attachments.${i}`] = ATTACHMENT_MISSING;
  }
  return { files, errors };
}

/** สร้างแถว Document ของไฟล์แนบ ผูกกับฉบับที่เพิ่งบันทึก — ผู้อัปโหลด = ผู้ทำรายการของ auditedTransaction */
async function attachToRevision(tx: TX, a: RevisionAttachment, contractId: string, revisionId: string, guaranteeIds: string[]) {
  const uploadedBy = currentAudit()?.actor;
  if (!uploadedBy) throw new Error("ต้องบันทึกไฟล์แนบภายใน auditedTransaction");
  const guaranteeId = a.guaranteeIndex != null ? (guaranteeIds[a.guaranteeIndex] ?? null) : null;
  await createDocumentTx(tx, { ...a, contractId, revisionId, uploadedBy, guaranteeId });
}

const iso = (d: Date | null) => (d ? fromDbDate(d) : null);
const asDate = (s: string) => new Date(`${s}T00:00:00Z`);

/** เลข core / จำนวน ต้องไม่เกินจำนวน core ของช่วงสาย */
function rangeError(l: ParsedLine, total: number, path: string): FieldErrors {
  if (l.coreNumbers.some((n) => n > total)) return { [`${path}.coreNumbers`]: `ช่วงสายนี้มี ${total} core` };
  if (l.quantityUnit === "CORE" && Number(l.quantity) > total) return { [`${path}.quantity`]: `ช่วงสายนี้มี ${total} core` };
  return {};
}

const isRouteLine = (l: ParsedLine) => FIBER_TYPES.includes(l.serviceType) && !l.fiberSegmentId && !!l.origin && !!l.destination;

async function loadSegmentLites(tx: TX): Promise<(SegmentLite & { totalCores: number })[]> {
  return (await tx.fiberSegment.findMany({ where: { deletedAt: null }, select: { id: true, nodeA: true, nodeB: true, cableType: true, distanceKm: true, totalCores: true } })).map((s) => ({
    id: s.id,
    nodeA: s.nodeA,
    nodeB: s.nodeB,
    cableType: s.cableType,
    distanceKm: s.distanceKm.toString(),
    totalCores: s.totalCores,
  }));
}

/**
 * ช่วงสายที่เลือกต้องมีจริง และเลข core/จำนวนไม่เกินจำนวน core ของช่วงสาย
 * รวมรายการที่ยังไม่ผูกช่วงสาย: ตรวจกับช่วงสายที่จะจับคู่ได้ หรือ 24 core ของเส้นทางใหม่ — ก่อนเขียนอะไรทั้งสิ้น
 */
async function segmentErrors(tx: TX, rev: ParsedRevision): Promise<FieldErrors> {
  const ids = [...new Set(rev.phases.flatMap((p) => p.lines.map((l) => l.fiberSegmentId).filter((x): x is string => !!x)))];
  const segs = new Map((await tx.fiberSegment.findMany({ where: { id: { in: ids } }, select: { id: true, totalCores: true } })).map((s) => [s.id, s.totalCores]));
  const all = rev.phases.some((p) => p.lines.some((l) => ROUTE_TYPES.includes(l.serviceType))) ? await loadSegmentLites(tx) : [];
  const errors: FieldErrors = {};
  rev.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      const path = `phases.${pi}.lines.${li}`;
      if (l.fiberSegmentId) {
        const total = segs.get(l.fiberSegmentId);
        if (total === undefined) errors[`${path}.fiberSegmentId`] = "ไม่พบช่วงสายนี้";
        else Object.assign(errors, rangeError(l, total, path));
      } else if (isRouteLine(l)) {
        const hit = findSegment(all, l.serviceType, l.cableType, l.origin, l.destination!);
        Object.assign(errors, rangeError(l, hit ? (all.find((x) => x.id === hit.id)?.totalCores ?? NEW_SEGMENT_CORES) : NEW_SEGMENT_CORES, path));
      }
    }),
  );
  // แถวของระยะเดียวกันที่ใช้เส้นทางเดียวกัน รวม core ต้องไม่เกินจำนวน core ของเส้นทาง (error ราย-แถวที่มีอยู่แล้วมาก่อน)
  rev.phases.forEach((p, pi) => {
    for (const [li, msg] of routeCoreOverflow(p.lines, all)) errors[`phases.${pi}.lines.${li}.quantity`] ??= msg;
  });
  return errors;
}

export const SHARED_WITH_UNKNOWN = "ไม่พบบริษัทที่ใช้ร่วม";
export const SHARED_WITH_OWN = "บริษัทของฉบับนี้ไม่ต้องเลือกในกลุ่มใช้ร่วม";

/** บริษัทที่ใช้ร่วมของแต่ละแถวต้องมีจริง และไม่รวมบริษัทของฉบับนี้ — error ราย path "phases.i.lines.j.sharedWith" */
async function partnerErrors(tx: TX, ownCustomerId: string, rev: ParsedRevision): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  if (!rev.sharedWith.length) return errors;
  const known = new Set((await tx.customer.findMany({ where: { id: { in: rev.sharedWith } }, select: { id: true } })).map((c) => c.id));
  rev.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      if (l.sharedWith.includes(ownCustomerId)) errors[`phases.${pi}.lines.${li}.sharedWith`] = SHARED_WITH_OWN;
      else if (l.sharedWith.some((id) => !known.has(id))) errors[`phases.${pi}.lines.${li}.sharedWith`] = SHARED_WITH_UNKNOWN;
    }),
  );
  return errors;
}

/**
 * รายการ Fiber ที่ระบุต้นทาง→ปลายทางแต่ยังไม่ผูกช่วงสาย → จับคู่กับเส้นทางเดิม (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์)
 * ถ้าไม่มี → สร้างเส้นทางใหม่ 1 ช่วง (24 core ว่าง) ต่อเส้นทาง+ชนิดสาย แล้วใช้ร่วมกันทุกแถวที่พิมพ์เหมือนกัน
 * ต้องเรียกหลังตรวจข้อมูลผ่านแล้วเท่านั้น (ไม่สร้างช่วงสายถ้าจะ return error)
 */
export async function resolveSegmentsTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string; source?: string }): Promise<ParsedRevision> {
  if (!rev.phases.some((p) => p.lines.some(isRouteLine))) return rev;
  const segments: SegmentLite[] = await loadSegmentLites(tx);
  // แถวที่มีชนิดสาย (DF/OPGW/Submarine) จับคู่/สร้างเส้นทางก่อน แถวที่ไม่ระบุชนิดสาย (Wavelength) ทำทีหลัง — ไม่อย่างนั้นเส้นทางใหม่
  // ที่ไม่ระบุชนิดสายจะรับทุกชนิด แล้ว DF กับ OPGW ไปรวมบนเส้นทาง 24 core เส้นเดียวโดยตัวตรวจ core รวม (routeCoreOverflow) ไม่เห็น
  const resolved = new Map<ParsedLine, string>();
  for (const cabled of [true, false]) {
    for (const l of rev.phases.flatMap((p) => p.lines)) {
      if (!isRouteLine(l) || !l.destination || (newSegmentCable(l.serviceType, l.cableType) != null) !== cabled) continue;
      let hit = findSegment(segments, l.serviceType, l.cableType, l.origin, l.destination);
      if (!hit) {
        const cableType = newSegmentCable(l.serviceType, l.cableType);
        const created = await tx.fiberSegment.create({
          data: {
            nodeA: l.origin,
            nodeB: l.destination,
            cableType,
            totalCores: NEW_SEGMENT_CORES,
            distanceKm: l.distanceKm ?? "0",
            regionId: ctx.regionId,
            note: `สร้างจาก${ctx.source ?? "สัญญา"} ${ctx.contractNo} — รอข้อมูลจริงจากฝ่ายเทคนิค`,
          },
          select: { id: true },
        });
        for (let n = 1; n <= NEW_SEGMENT_CORES; n++) await tx.coreAssignment.create({ data: { segmentId: created.id, coreNumber: n, status: "FREE" } });
        hit = { id: created.id, nodeA: l.origin, nodeB: l.destination, cableType, distanceKm: l.distanceKm ?? "0" };
        segments.push(hit);
      }
      resolved.set(l, hit.id);
    }
  }
  return { ...rev, phases: rev.phases.map((p) => ({ ...p, lines: p.lines.map((l) => (resolved.has(l) ? { ...l, fiberSegmentId: resolved.get(l)! } : l)) })) };
}

/** สร้าง revision + ระยะ + รายการ คืน id ของรายการในระยะที่มีผล (สำหรับผูก core) */
async function writeRevision(tx: TX, contractId: string, revisionNo: number, rev: ParsedRevision, totalValue: string | null, guarantee: string | null, today: string, regionId: string | null) {
  const r = await tx.contractRevision.create({
    data: {
      contractId,
      revisionNo,
      revisionType: rev.revisionType,
      signedDate: rev.signedDate ? asDate(rev.signedDate) : null,
      documentRefs: rev.documentRefs,
      totalContractValue: totalValue,
      guaranteeAmount: guarantee,
      note: rev.note,
    },
    select: { id: true },
  });
  const { needs, guaranteeIds } = await writeRevisionContent(tx, r.id, rev, today, regionId);
  return { revisionId: r.id, needs, guaranteeIds };
}

/** สร้างบริษัทใช้ร่วม + ระยะ + รายการของ revision คืนความต้องการ core ของระยะที่มีผล */
async function writeRevisionContent(tx: TX, revisionId: string, rev: ParsedRevision, today: string, regionId: string | null): Promise<{ needs: CoreNeed[]; guaranteeIds: string[] }> {
  const r = { id: revisionId };
  for (const customerId of rev.sharedWith) await tx.revisionSharePartner.create({ data: { revisionId: r.id, customerId } });
  // id ของหลักประกันตามลำดับแถว (ใช้ผูกไฟล์แนบรายแถว)
  const guaranteeIds: string[] = [];
  for (const g of rev.guarantees) {
    const row = await tx.contractGuarantee.create({ data: { revisionId: r.id, type: g.type, amount: g.amount, validFrom: asDate(g.validFrom), validTo: g.validTo ? asDate(g.validTo) : null, note: g.note }, select: { id: true } });
    guaranteeIds.push(row.id);
  }
  const eff = effectivePhaseIndex(rev.phases, today);
  const needs: CoreNeed[] = [];
  for (const [pi, p] of rev.phases.entries()) {
    const phase = await tx.revisionPhase.create({
      data: { revisionId: r.id, phaseNo: p.phaseNo, effectiveStart: asDate(p.effectiveStart), effectiveEnd: asDate(p.effectiveEnd), monthlyTotal: p.monthlyTotal },
      select: { id: true },
    });
    for (const { sharedWith, ...l } of p.lines) {
      // รายการสถานที่ผูกกับหน้าสถานที่ตามชื่อ (ไม่มีก็สร้างใหม่ใช้เขตของสัญญา)
      const siteId = l.serviceType === "SITE" ? await siteForLineTx(tx, l.origin, regionId) : null;
      const li = await tx.serviceLineItem.create({ data: { ...l, siteId, phaseId: phase.id }, select: { id: true } });
      for (const customerId of sharedWith) await tx.lineSharePartner.create({ data: { lineItemId: li.id, customerId } });
      if (pi === eff && l.fiberSegmentId && l.quantityUnit === "CORE") {
        needs.push({ key: li.id, segmentId: l.fiberSegmentId, cores: Math.round(Number(l.quantity)), coreNumbers: l.coreNumbers });
      }
    }
  }
  return { needs, guaranteeIds };
}

const CORE_SELECT = { id: true, segmentId: true, coreNumber: true, status: true } as const;

/**
 * ผูก core ตามแผน — core เดิมของสัญญา = core ที่ผูกกับรายการของ revision ก่อนหน้า
 * existing: ส่งมาเองเมื่อรายการเดิมถูกลบก่อนวางแผน (แก้ไขข้อมูลฉบับเดิม / ลบฉบับล่าสุด)
 */
async function applyCores(tx: TX, contractId: string, needs: CoreNeed[], existing?: ExistingCore[]) {
  existing ??= await tx.coreAssignment.findMany({
    where: { serviceLineItem: { phase: { revision: { contractId } } }, NOT: { serviceLineItemId: { in: needs.map((n) => n.key) } } },
    select: CORE_SELECT,
  });
  const plan = planCores(existing, needs);
  const reservations = new Set(await reservationIdsOfCoresTx(tx, { id: { in: plan.release } }));
  for (const x of plan.relink) await tx.coreAssignment.update({ where: { id: x.id }, data: { serviceLineItemId: x.key } });
  for (const x of plan.claim) {
    // ผูกได้ตาม isClaimableCore (ว่าง / จองแบบเดิม / ใบที่ยืนยันแล้ว) — คง reservationId ไว้ให้การจองเป็น LINKED; core รอยืนยันตกเป็นรอระบุ
    const hit = await tx.coreAssignment.findFirst({
      where: {
        segmentId: x.segmentId,
        coreNumber: x.coreNumber,
        serviceLineItemId: null,
        OR: [{ status: { in: ["FREE", "RESERVED"] }, reservationId: null }, { status: "IN_USE", reservationId: { not: null } }],
      },
      select: { id: true, reservationId: true },
    });
    if (hit) {
      await tx.coreAssignment.update({ where: { id: hit.id }, data: { status: "IN_USE", serviceLineItemId: x.key, statusReason: null, usedBy: null } });
      if (hit.reservationId) reservations.add(hit.reservationId);
    }
    // core เลขนั้นไม่ว่าง → ให้เป็นรอระบุ ฝ่ายเทคนิคตรวจสอบภายหลัง
    else await tx.coreAssignment.create({ data: { segmentId: x.segmentId, serviceLineItemId: x.key, status: "PENDING", coreNumber: null } });
  }
  for (const x of plan.createPending)
    for (let i = 0; i < x.count; i++) await tx.coreAssignment.create({ data: { segmentId: x.segmentId, serviceLineItemId: x.key, status: "PENDING", coreNumber: null } });
  for (const id of plan.release) await tx.coreAssignment.update({ where: { id }, data: FREED_CORE });
  for (const id of plan.remove) await tx.coreAssignment.delete({ where: { id } });
  await syncReservationsTx(tx, [...reservations]);
}

const asInput = (no: number, rev: ParsedRevision) => ({
  revisionNo: no,
  phases: rev.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: p.effectiveStart, effectiveEnd: p.effectiveEnd, monthlyTotal: p.monthlyTotal })),
});

/**
 * เขตของสัญญาเมื่อไม่ได้เลือกเขตในฟอร์ม: ใช้เขตของเส้นทางที่ผูกแล้ว (ช่วงสาย/ท่อ/Bandwidth ที่มีในทะเบียน) รายการแรกที่มีเขต
 * shortcut: เส้นทางใหม่ที่เพิ่งสร้างตอนบันทึกยังไม่มีเขต จึงไม่นับ — ถ้าไม่มีเลย = null (ตามช่วงสาย)
 */
async function regionOfRoutesTx(tx: TX, rev: ParsedRevision): Promise<string | null> {
  const lines = rev.phases.flatMap((p) => p.lines);
  const ids = (k: "fiberSegmentId" | "conduitRouteId" | "bandwidthRouteId") => lines.flatMap((l) => (l[k] ? [l[k]] : []));
  const [segs, ducts, bws] = await Promise.all([
    tx.fiberSegment.findMany({ where: { id: { in: ids("fiberSegmentId") } }, select: { regionId: true } }),
    tx.conduitRoute.findMany({ where: { id: { in: ids("conduitRouteId") } }, select: { regionId: true } }),
    tx.bandwidthRoute.findMany({ where: { id: { in: ids("bandwidthRouteId") } }, select: { regionId: true } }),
  ]);
  return [...segs, ...ducts, ...bws].find((r) => r.regionId)?.regionId ?? null;
}

/** เขตที่ส่งมาต้องมีในระบบทุกเขต */
async function regionIdsError(tx: TX, ids: string[]): Promise<string | null> {
  if (!ids.length) return null;
  return (await tx.region.count({ where: { id: { in: ids } } })) === ids.length ? null : "เขตไม่ถูกต้อง";
}

/** เขตที่ใช้เป็นค่าตั้งต้นตอนสร้างช่วงสาย/เส้นทาง/สถานที่ใหม่: มีเขตเดียวจึงใช้ได้; หลายเขต = ไม่รู้ว่าเขตไหน → ไม่ใส่ */
const singleRegion = (ids: string[]): string | null => (ids.length === 1 ? ids[0] : null);

/** ฟิลด์ของหัวสัญญาที่เป็นคอลัมน์ตรง ๆ (เขตเป็นความสัมพันธ์หลายต่อหลาย แยกเขียน) */
const headerColumns = (h: ParsedHeader) => ({ contractNo: h.contractNo, customerId: h.customerId, guaranteeType: h.guaranteeType, autoRenewYears: h.autoRenewYears, paymentDays: h.paymentDays, note: h.note });

export async function createContractTx(tx: TX, h: ParsedHeader, rev: ParsedRevision, today: string, attachments: RevisionAttachment[] = []): Promise<Out> {
  const { files, errors } = await storedAttachments(attachments);
  if (await tx.contract.findUnique({ where: { contractNo: h.contractNo }, select: { id: true } })) errors.contractNo = "เลขที่สัญญานี้มีในระบบแล้ว";
  if (!(await tx.customer.findUnique({ where: { id: h.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบบริษัท";
  const regionErr = await regionIdsError(tx, h.regionIds);
  if (regionErr) errors.regionIds = regionErr;
  Object.assign(errors, await segmentErrors(tx, rev), await ductRouteErrors(tx, rev), await bandwidthRouteErrors(tx, rev), await partnerErrors(tx, h.customerId, rev));
  if (Object.keys(errors).length) return { errors };
  const ctxRegion = singleRegion(h.regionIds);
  rev = await resolveSegmentsTx(tx, rev, { regionId: ctxRegion, contractNo: h.contractNo });
  rev = await resolveDuctRoutesTx(tx, rev, { regionId: ctxRegion, contractNo: h.contractNo });
  rev = await resolveBandwidthRoutesTx(tx, rev, { regionId: ctxRegion, contractNo: h.contractNo });
  const regionId = ctxRegion ?? (h.regionIds.length ? null : await regionOfRoutesTx(tx, rev));
  const regionIds = h.regionIds.length ? h.regionIds : regionId ? [regionId] : [];

  const total = contractValueWith([], asInput(0, rev));
  const guarantee = rev.guaranteeAmount ?? (total ? guaranteeAmount(total).toFixed(2) : null);
  const c = await tx.contract.create({
    data: {
      ...headerColumns(h),
      regions: { connect: regionIds.map((id) => ({ id })) },
      signedDate: rev.signedDate ? asDate(rev.signedDate) : null,
      startDate: asDate(rev.phases[0].effectiveStart),
      endDate: asDate(rev.phases.at(-1)!.effectiveEnd),
      guaranteeAmount: guarantee,
    },
    select: { id: true },
  });
  const { revisionId, needs, guaranteeIds } = await writeRevision(tx, c.id, 0, { ...rev, revisionType: "ORIGINAL" }, total?.toFixed(2) ?? null, guarantee, today, regionId);
  await applyCores(tx, c.id, needs);
  await syncDuctsTx(tx, c.id, today);
  for (const f of files) await attachToRevision(tx, f, c.id, revisionId, guaranteeIds);
  return { id: c.id };
}

/** เพิ่มเอกสารการเปลี่ยนแปลง = revision ใหม่เสมอ (ไม่แก้ revision เดิม); หัวสัญญาอัปเดตเฉพาะค่าที่สะท้อน revision ล่าสุด — แก้ข้อมูลที่กรอกผิดใช้ editRevisionTx */
export async function reviseContractTx(tx: TX, contractId: string, rev: ParsedRevision, today: string, attachments: RevisionAttachment[] = []): Promise<Out> {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      status: true,
      contractNo: true,
      customerId: true,
      regions: { select: { id: true } },
      startDate: true,
      revisions: { select: { revisionNo: true, phases: { select: { phaseNo: true, effectiveStart: true, effectiveEnd: true, monthlyTotal: true } } } },
    },
  });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status === "CANCELLED") return { message: "สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" };
  const stored = await storedAttachments(attachments);
  const errors = { ...(await segmentErrors(tx, rev)), ...(await ductRouteErrors(tx, rev)), ...(await bandwidthRouteErrors(tx, rev)), ...(await partnerErrors(tx, k.customerId, rev)), ...stored.errors };
  if (Object.keys(errors).length) return { errors };
  const ctxRegion = singleRegion(k.regions.map((r) => r.id));
  rev = await resolveSegmentsTx(tx, rev, { regionId: ctxRegion, contractNo: k.contractNo });
  rev = await resolveDuctRoutesTx(tx, rev, { regionId: ctxRegion, contractNo: k.contractNo });
  rev = await resolveBandwidthRoutesTx(tx, rev, { regionId: ctxRegion, contractNo: k.contractNo });

  const revisionNo = Math.max(-1, ...k.revisions.map((r) => r.revisionNo)) + 1;
  const previous: RevisionInput[] = k.revisions.map((r) => ({
    revisionNo: r.revisionNo,
    phases: r.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: iso(p.effectiveStart), effectiveEnd: iso(p.effectiveEnd), monthlyTotal: p.monthlyTotal.toString() })),
  }));
  const total = contractValueWith(previous, asInput(revisionNo, rev));
  const guarantee = rev.guaranteeAmount ?? (total ? guaranteeAmount(total).toFixed(2) : null);

  const { revisionId, needs, guaranteeIds } = await writeRevision(tx, contractId, revisionNo, rev, total?.toFixed(2) ?? null, guarantee, today, ctxRegion);
  const first = rev.phases[0].effectiveStart;
  const start = iso(k.startDate);
  await tx.contract.update({
    where: { id: contractId },
    data: {
      endDate: asDate(rev.phases.at(-1)!.effectiveEnd),
      ...(!start || first < start ? { startDate: asDate(first) } : {}),
      ...(guarantee ? { guaranteeAmount: guarantee } : {}),
      // สัญญาที่หมดอายุแล้วต่อด้วยการแก้ไข → กลับมาใช้งาน
      ...(k.status === "EXPIRED" && rev.phases.at(-1)!.effectiveEnd >= today ? { status: "ACTIVE" as const } : {}),
    },
  });
  await applyCores(tx, contractId, needs);
  await syncDuctsTx(tx, contractId, today);
  for (const f of stored.files) await attachToRevision(tx, f, contractId, revisionId, guaranteeIds);
  return { id: contractId, revisionNo };
}

export const ONLY_LATEST = "แก้ไขหรือลบได้เฉพาะฉบับล่าสุด — ฉบับก่อนหน้ามีฉบับที่ต่อจากกันอยู่";
const HAS_DEPENDENTS = "รายการบริการของฉบับนี้มีข้อมูลอุปกรณ์หรือการแบ่งค่าใช้จ่ายผูกอยู่ — แก้ไข/ลบจากหน้านี้ไม่ได้";

/** ลบระยะ + รายการ + บริษัทใช้ร่วมของ revision (core ที่ผูกอยู่ถูกปลดไว้ก่อน ผู้เรียกวางแผน core ใหม่) */
async function clearRevisionContent(tx: TX, revisionId: string): Promise<{ message: string } | null> {
  const lines = await tx.serviceLineItem.findMany({
    where: { phase: { revisionId } },
    select: { id: true, _count: { select: { costShares: true, siteEquipment: true } } },
  });
  if (lines.some((l) => l._count.costShares || l._count.siteEquipment)) return { message: HAS_DEPENDENTS };
  const ids = lines.map((l) => l.id);
  await tx.coreAssignment.updateMany({ where: { serviceLineItemId: { in: ids } }, data: { serviceLineItemId: null } });
  await tx.lineSharePartner.deleteMany({ where: { lineItemId: { in: ids } } });
  await tx.serviceLineItem.deleteMany({ where: { id: { in: ids } } });
  await tx.revisionPhase.deleteMany({ where: { revisionId } });
  await tx.revisionSharePartner.deleteMany({ where: { revisionId } });
  await tx.contractGuarantee.deleteMany({ where: { revisionId } });
  return null;
}

/** core ทั้งหมดที่สัญญานี้ถืออยู่ (ผูกกับรายการของทุก revision) */
const contractCores = (tx: TX, contractId: string) => tx.coreAssignment.findMany({ where: { serviceLineItem: { phase: { revision: { contractId } } } }, select: CORE_SELECT });

/**
 * แก้ไขข้อมูลที่กรอกผิดของฉบับล่าสุด "ในฉบับเดิม" (ไม่สร้างฉบับใหม่) — ข้อยกเว้นของกฎ "แก้สัญญา = revision ใหม่"
 * ใช้เฉพาะเมื่อข้อมูลที่บันทึกไม่ตรงเอกสารจริง; ทุกช่องที่เปลี่ยนถูกบันทึกใน audit log พร้อมเหตุผล
 * header: ส่งมาเมื่อแก้ต้นฉบับ (ครั้งที่ 0) เท่านั้น
 * core: core ที่สัญญาถืออยู่ถูกวางแผนใหม่ตามรายการที่แก้ (เลขเดิมคงไว้, เพิ่ม = รอระบุ, ลด = คืน)
 */
export async function editRevisionTx(
  tx: TX,
  contractId: string,
  revisionNo: number,
  header: ParsedHeader | null,
  rev: ParsedRevision,
  today: string,
  attachments: RevisionAttachment[] = [],
): Promise<Out> {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      status: true,
      contractNo: true,
      customerId: true,
      regions: { select: { id: true } },
      revisions: { select: { id: true, revisionNo: true, phases: { select: { phaseNo: true, effectiveStart: true, effectiveEnd: true, monthlyTotal: true } } } },
    },
  });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status === "CANCELLED") return { message: "สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" };
  const target = k.revisions.find((r) => r.revisionNo === revisionNo);
  if (!target) return { message: "ไม่พบฉบับนี้ อาจถูกลบไปแล้ว" };
  if (revisionNo !== Math.max(...k.revisions.map((r) => r.revisionNo))) return { message: ONLY_LATEST };
  // หัวสัญญาแก้ที่ updateContractHeaderTx — ต้นฉบับจึงส่ง header มาหรือไม่ก็ได้ แต่ฉบับเปลี่ยนแปลงห้ามส่ง
  if (revisionNo > 0 && header !== null) return { message: "ข้อมูลที่ส่งมาไม่ตรงกับฉบับที่แก้ไข" };

  const customerId = header?.customerId ?? k.customerId;
  const regionId = singleRegion(header ? header.regionIds : k.regions.map((r) => r.id));
  const contractNo = header?.contractNo ?? k.contractNo;
  const stored = await storedAttachments(attachments);
  const errors: FieldErrors = { ...stored.errors };
  if (header) {
    const dup = await tx.contract.findUnique({ where: { contractNo: header.contractNo }, select: { id: true } });
    if (dup && dup.id !== contractId) errors.contractNo = "เลขที่สัญญานี้มีในระบบแล้ว";
    if (!(await tx.customer.findUnique({ where: { id: header.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบบริษัท";
    const regionErr = await regionIdsError(tx, header.regionIds);
    if (regionErr) errors.regionIds = regionErr;
  }
  Object.assign(errors, await segmentErrors(tx, rev), await ductRouteErrors(tx, rev), await bandwidthRouteErrors(tx, rev), await partnerErrors(tx, customerId, rev));
  if (Object.keys(errors).length) return { errors };
  rev = await resolveSegmentsTx(tx, rev, { regionId, contractNo });
  rev = await resolveDuctRoutesTx(tx, rev, { regionId, contractNo });
  rev = await resolveBandwidthRoutesTx(tx, rev, { regionId, contractNo });

  const previous: RevisionInput[] = k.revisions
    .filter((r) => r.revisionNo < revisionNo)
    .map((r) => ({
      revisionNo: r.revisionNo,
      phases: r.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: iso(p.effectiveStart), effectiveEnd: iso(p.effectiveEnd), monthlyTotal: p.monthlyTotal.toString() })),
    }));
  const total = contractValueWith(previous, asInput(revisionNo, rev));
  const guarantee = rev.guaranteeAmount ?? (total ? guaranteeAmount(total).toFixed(2) : null);

  // core ที่สัญญาถืออยู่ — เก็บไว้ก่อนลบรายการเดิม แล้ววางแผนใหม่กับรายการที่แก้
  // ไฟล์ของหลักประกันเดิม — ผูกกลับกับแถวใหม่ที่แก้จากแถวเดิม (ไฟล์ไม่หลุดจากรายการ)
  const linked = await tx.document.findMany({ where: { revisionId: target.id, guaranteeId: { not: null } }, select: { id: true, guaranteeId: true } });
  const existing = await contractCores(tx, contractId);
  const blocked = await clearRevisionContent(tx, target.id);
  if (blocked) return blocked;
  await tx.contractRevision.update({
    where: { id: target.id },
    data: {
      revisionType: revisionNo === 0 ? "ORIGINAL" : rev.revisionType,
      signedDate: rev.signedDate ? asDate(rev.signedDate) : null,
      documentRefs: rev.documentRefs,
      totalContractValue: total?.toFixed(2) ?? null,
      guaranteeAmount: guarantee,
      note: rev.note,
    },
  });
  const { needs, guaranteeIds } = await writeRevisionContent(tx, target.id, rev, today, regionId);
  const relink = new Map(rev.guarantees.flatMap((g, i) => (g.id ? [[g.id, guaranteeIds[i]] as const] : [])));
  for (const d of linked) {
    const to = d.guaranteeId ? relink.get(d.guaranteeId) : undefined;
    if (to) await tx.document.update({ where: { id: d.id }, data: { guaranteeId: to } });
  }
  await applyCores(tx, contractId, needs, existing);
  await syncDuctsTx(tx, contractId, today);

  const starts = [...previous.flatMap((r) => r.phases.map((p) => p.effectiveStart)), rev.phases[0].effectiveStart].filter((d): d is string => !!d).sort();
  await tx.contract.update({
    where: { id: contractId },
    data: {
      ...(header ?? {}),
      ...(revisionNo === 0 ? { signedDate: rev.signedDate ? asDate(rev.signedDate) : null } : {}),
      startDate: starts.length ? asDate(starts[0]) : null,
      endDate: asDate(rev.phases.at(-1)!.effectiveEnd),
      guaranteeAmount: guarantee,
    },
  });
  for (const f of stored.files) await attachToRevision(tx, f, contractId, target.id, guaranteeIds);
  return { id: contractId, revisionNo };
}

/**
 * ลบเอกสารการเปลี่ยนแปลงฉบับล่าสุดที่บันทึกผิด (ครั้งที่ ≥ 1) — ต้นฉบับลบจากที่นี่ไม่ได้
 * ฉบับก่อนหน้ากลับมามีผล: core ที่สัญญาถืออยู่ผูกกลับกับรายการของฉบับก่อนหน้า (เลขเดิมคงไว้), หัวสัญญากลับเป็นค่าของฉบับก่อนหน้า
 * ไฟล์ที่แนบกับฉบับนี้ถูกลบด้วย — คืน fileKeys ให้ผู้เรียกลบไฟล์จริงหลัง commit
 */
export async function deleteRevisionTx(tx: TX, contractId: string, revisionNo: number, today: string): Promise<{ id: string; previousNo: number; fileKeys: string[] } | { message: string }> {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      status: true,
      revisions: {
        orderBy: { revisionNo: "desc" },
        select: {
          id: true,
          revisionNo: true,
          guaranteeAmount: true,
          phases: {
            orderBy: { phaseNo: "asc" },
            select: { effectiveStart: true, effectiveEnd: true, lineItems: { select: { id: true, fiberSegmentId: true, quantity: true, quantityUnit: true, coreNumbers: true } } },
          },
        },
      },
    },
  });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status === "CANCELLED") return { message: "สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" };
  const [target, prev] = k.revisions;
  if (!target || target.revisionNo !== revisionNo) return { message: k.revisions.some((r) => r.revisionNo === revisionNo) ? ONLY_LATEST : "ไม่พบฉบับนี้ อาจถูกลบไปแล้ว" };
  if (revisionNo === 0 || !prev) return { message: "ต้นฉบับลบจากที่นี่ไม่ได้" };

  const existing = await contractCores(tx, contractId);
  const blocked = await clearRevisionContent(tx, target.id);
  if (blocked) return blocked;
  const docs = await tx.document.findMany({ where: { revisionId: target.id }, select: { id: true, fileKey: true } });
  await tx.document.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
  await tx.contractRevision.delete({ where: { id: target.id } });

  // ฉบับก่อนหน้ากลับมาถือ core ตามระยะที่มีผลของฉบับนั้น
  const phases = prev.phases.map((p) => ({ effectiveStart: iso(p.effectiveStart) ?? "", effectiveEnd: iso(p.effectiveEnd) ?? "", lines: p.lineItems }));
  const eff = phases[effectivePhaseIndex(phases, today)];
  const needs: CoreNeed[] = (eff?.lines ?? [])
    .filter((l) => l.fiberSegmentId && l.quantityUnit === "CORE")
    .map((l) => ({ key: l.id, segmentId: l.fiberSegmentId!, cores: Math.round(Number(l.quantity)), coreNumbers: l.coreNumbers }));
  await applyCores(tx, contractId, needs, existing);
  await syncDuctsTx(tx, contractId, today);

  const last = prev.phases.at(-1);
  const starts = k.revisions
    .slice(1)
    .flatMap((r) => r.phases.map((p) => p.effectiveStart))
    .filter((d): d is Date => !!d)
    .sort((a, b) => a.getTime() - b.getTime());
  await tx.contract.update({
    where: { id: contractId },
    data: { ...(starts[0] ? { startDate: starts[0] } : {}), ...(last?.effectiveEnd ? { endDate: last.effectiveEnd } : {}), guaranteeAmount: prev.guaranteeAmount },
  });
  return { id: contractId, previousNo: prev.revisionNo, fileKeys: docs.map((d) => d.fileKey) };
}

export const CUSTOMER_IS_PARTNER = "บริษัทนี้อยู่ในกลุ่มใช้ร่วมของสัญญานี้ — เอาออกจากกลุ่มใช้ร่วมก่อน";

/**
 * แก้ข้อมูลหัวสัญญา (เลขที่ บริษัท เขต ประเภทหลักประกัน ต่ออายุ หมายเหตุ) ของทุกสัญญา — ไม่แตะฉบับ/รายการบริการ
 * ค่าเดิม/ค่าใหม่ทุกช่องบันทึกใน audit log โดย extension
 */
export async function updateContractHeaderTx(tx: TX, contractId: string, h: ParsedHeader): Promise<Out> {
  const k = await tx.contract.findUnique({ where: { id: contractId }, select: { id: true } });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  const errors: FieldErrors = {};
  const dup = await tx.contract.findUnique({ where: { contractNo: h.contractNo }, select: { id: true } });
  if (dup && dup.id !== contractId) errors.contractNo = "เลขที่สัญญานี้มีในระบบแล้ว";
  if (!(await tx.customer.findUnique({ where: { id: h.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบบริษัท";
  else {
    const partner =
      (await tx.revisionSharePartner.count({ where: { customerId: h.customerId, revision: { contractId } } })) +
      (await tx.lineSharePartner.count({ where: { customerId: h.customerId, lineItem: { phase: { revision: { contractId } } } } }));
    if (partner) errors.customerId = CUSTOMER_IS_PARTNER;
  }
  const regionErr = await regionIdsError(tx, h.regionIds);
  if (regionErr) errors.regionIds = regionErr;
  if (Object.keys(errors).length) return { errors };
  await tx.contract.update({ where: { id: contractId }, data: { ...headerColumns(h), regions: { set: h.regionIds.map((id) => ({ id })) } } });
  return { id: contractId };
}

/**
 * วางแผน core ใหม่ให้รายการของระยะที่มีผลในฉบับล่าสุด (ใช้เมื่อสัญญาที่ยกเลิกกลับมาใช้งาน)
 * core ที่สัญญายังถืออยู่ผูกต่อ; ที่คืนไปแล้ว → จองเลขตามสัญญาถ้ายังว่าง ไม่งั้นเป็นรอระบุ
 */
export async function replanLatestCoresTx(tx: TX, contractId: string, today: string) {
  const latest = await tx.contractRevision.findFirst({
    where: { contractId },
    orderBy: { revisionNo: "desc" },
    select: {
      phases: {
        orderBy: { phaseNo: "asc" },
        select: { effectiveStart: true, effectiveEnd: true, lineItems: { select: { id: true, fiberSegmentId: true, quantity: true, quantityUnit: true, coreNumbers: true } } },
      },
    },
  });
  if (!latest) return;
  const phases = latest.phases.map((p) => ({ effectiveStart: iso(p.effectiveStart) ?? "", effectiveEnd: iso(p.effectiveEnd) ?? "", lines: p.lineItems }));
  const eff = phases[effectivePhaseIndex(phases, today)];
  const needs: CoreNeed[] = (eff?.lines ?? [])
    .filter((l) => l.fiberSegmentId && l.quantityUnit === "CORE")
    .map((l) => ({ key: l.id, segmentId: l.fiberSegmentId!, cores: Math.round(Number(l.quantity)), coreNumbers: l.coreNumbers }));
  await applyCores(tx, contractId, needs, await contractCores(tx, contractId));
  await syncDuctsTx(tx, contractId, today);
}
