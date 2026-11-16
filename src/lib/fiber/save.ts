import type { CoreStatus } from "@/generated/prisma/enums";
import { routeKey } from "@/lib/contracts/routes";
import type { TX } from "@/lib/db";
import { planLineCores, planResize, resolveRegionId, type CoreRow } from "./compute";
import type { FieldErrors, LossInput, SegmentInput } from "./validate";

/**
 * เขียนข้อมูลเส้นทาง / core / ผล OTDR — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวเขียนทีละแถว (ไม่ใช้ createMany/nested create) เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

export type Saved<T = object> = ({ ok: true } & T) | { errors: FieldErrors } | { message: string };

const MISSING = { message: "ไม่พบเส้นทางนี้ อาจถูกลบไปแล้ว" };

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

const coreRows = (tx: TX, segmentId: string): Promise<CoreRow[]> =>
  tx.coreAssignment.findMany({ where: { segmentId }, select: { id: true, coreNumber: true, status: true, serviceLineItemId: true } });

/** เขตที่เลือกต้องมีจริง; ไม่เลือกเขต → หาจากจังหวัด/อำเภอ (ราชบุรี/บ้านโป่ง → กฟก.3) */
async function resolveLocation(tx: TX, d: SegmentInput): Promise<{ regionId: string | null } | { errors: FieldErrors }> {
  if (d.regionId) {
    const hit = await tx.region.findUnique({ where: { id: d.regionId }, select: { id: true } });
    return hit ? { regionId: hit.id } : { errors: { regionId: "เขตไม่ถูกต้อง" } };
  }
  if (!d.province) return { regionId: null };
  const rules = (await tx.province.findMany({ select: { name: true, defaultRegionId: true, districtOverrides: { select: { district: true, regionId: true } } } })).map((p) => ({
    name: p.name,
    defaultRegionId: p.defaultRegionId,
    overrides: p.districtOverrides,
  }));
  return { regionId: resolveRegionId(d.province, d.district, rules) };
}

/** เส้นทางเดียวกัน (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์) + ชนิดสายเดียวกัน ถือว่าซ้ำ */
async function duplicateRoute(tx: TX, d: SegmentInput, exceptId?: string): Promise<boolean> {
  const key = routeKey(d.nodeA, d.nodeB);
  const all = await tx.fiberSegment.findMany({ select: { id: true, nodeA: true, nodeB: true, cableType: true } });
  return all.some((s) => s.id !== exceptId && s.cableType === d.cableType && routeKey(s.nodeA, s.nodeB) === key);
}

const DUPLICATE: FieldErrors = { nodeB: "มีเส้นทางต้นทาง–ปลายทางนี้ (ชนิดสายเดียวกัน) ในระบบแล้ว" };

export async function createSegmentTx(tx: TX, d: SegmentInput): Promise<Saved<{ id: string }>> {
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  if (await duplicateRoute(tx, d)) return { errors: DUPLICATE };
  const s = await tx.fiberSegment.create({ data: { ...d, regionId: loc.regionId }, select: { id: true } });
  for (let n = 1; n <= d.totalCores; n++) await tx.coreAssignment.create({ data: { segmentId: s.id, coreNumber: n, status: "FREE" } });
  return { ok: true, id: s.id };
}

export async function updateSegmentTx(tx: TX, id: string, d: SegmentInput): Promise<Saved> {
  if (!(await tx.fiberSegment.findUnique({ where: { id }, select: { id: true } }))) return MISSING;
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  if (await duplicateRoute(tx, d, id)) return { errors: DUPLICATE };

  const resize = planResize(await coreRows(tx, id), d.totalCores);
  if (!resize.ok) return { errors: { totalCores: resize.error } };
  if (resize.plan.remove.length && (await tx.coreLossRecord.count({ where: { coreAssignmentId: { in: resize.plan.remove } } })))
    return { errors: { totalCores: "ลดจำนวน core ไม่ได้ — core ที่จะหายไปมีประวัติ Loss" } };

  await tx.fiberSegment.update({ where: { id }, data: { ...d, regionId: loc.regionId } });
  for (const coreId of resize.plan.remove) await tx.coreAssignment.delete({ where: { id: coreId } });
  for (const n of resize.plan.create) await tx.coreAssignment.create({ data: { segmentId: id, coreNumber: n, status: "FREE" } });
  return { ok: true };
}

/** ลบได้เฉพาะเส้นทางที่ยังไม่ถูกใช้: ไม่มีรายการบริการในสัญญา (ทุกฉบับแก้ไข) ไม่มี core ที่ไม่ว่าง และไม่มีเอกสารแนบ */
export async function deleteSegmentTx(tx: TX, id: string): Promise<Saved> {
  const s = await tx.fiberSegment.findUnique({ where: { id }, select: { _count: { select: { lineItems: true, documents: true, costShares: true } } } });
  if (!s) return MISSING;
  if (s._count.lineItems || s._count.costShares) return { message: `ลบไม่ได้ — มีรายการบริการในสัญญา ${s._count.lineItems} รายการที่ใช้เส้นทางนี้` };
  if (s._count.documents) return { message: "ลบไม่ได้ — มีเอกสารแนบกับเส้นทางนี้" };
  const rows = await coreRows(tx, id);
  if (rows.some((r) => r.status !== "FREE" || r.serviceLineItemId)) return { message: "ลบไม่ได้ — มี core ที่ไม่ว่าง ปรับเป็นว่างก่อน" };

  await tx.coreLossRecord.deleteMany({ where: { coreAssignment: { segmentId: id } } });
  for (const r of rows) await tx.coreAssignment.delete({ where: { id: r.id } });
  await tx.fiberSegment.delete({ where: { id } });
  return { ok: true };
}

/** กบท. กำหนดสถานะราย core — เฉพาะ core ที่ไม่ได้ผูกกับสัญญา */
export async function setCoreStatusTx(tx: TX, segmentId: string, coreNumber: number, status: CoreStatus): Promise<Saved> {
  const seg = await tx.fiberSegment.findUnique({ where: { id: segmentId }, select: { totalCores: true } });
  if (!seg) return MISSING;
  if (!Number.isInteger(coreNumber) || coreNumber < 1 || coreNumber > seg.totalCores) return { message: `เส้นทางนี้มี core 1–${seg.totalCores}` };
  const row = await tx.coreAssignment.findFirst({ where: { segmentId, coreNumber }, select: { id: true, serviceLineItemId: true } });
  if (row?.serviceLineItemId) return { message: `core ${coreNumber} ใช้งานตามสัญญาอยู่ — เปลี่ยนได้จากการแก้ไขสัญญา` };
  if (row) await tx.coreAssignment.update({ where: { id: row.id }, data: { status } });
  else await tx.coreAssignment.create({ data: { segmentId, coreNumber, status } });
  return { ok: true };
}

/** กบข./กดส. ระบุเลข core จริงทั้งชุดของรายการบริการ 1 รายการ (เลขที่ไม่ได้เลือกแล้วคืนเป็นว่าง ที่ยังขาดคงเป็นรอระบุ) */
export async function assignLineCoresTx(tx: TX, segmentId: string, lineItemId: string, numbers: number[]): Promise<Saved> {
  const seg = await tx.fiberSegment.findUnique({ where: { id: segmentId }, select: { totalCores: true } });
  if (!seg) return MISSING;
  const planned = planLineCores(await coreRows(tx, segmentId), lineItemId, numbers, seg.totalCores);
  if (!planned.ok) return { errors: { cores: planned.error } };
  const { claim, release, removePending, createPending } = planned.plan;

  for (const id of release) await tx.coreAssignment.update({ where: { id }, data: { status: "FREE", serviceLineItemId: null } });
  for (const id of claim) await tx.coreAssignment.update({ where: { id }, data: { status: "IN_USE", serviceLineItemId: lineItemId } });
  for (const id of removePending) await tx.coreAssignment.delete({ where: { id } });
  for (let i = 0; i < createPending; i++) await tx.coreAssignment.create({ data: { segmentId, serviceLineItemId: lineItemId, status: "PENDING", coreNumber: null } });
  return { ok: true };
}

/** กบข./กดส. บันทึกผลทดสอบ OTDR ของ core 1 แกน */
export async function addLossTx(tx: TX, segmentId: string, d: LossInput): Promise<Saved> {
  if (!(await tx.fiberSegment.findUnique({ where: { id: segmentId }, select: { id: true } }))) return MISSING;
  const row = await tx.coreAssignment.findFirst({ where: { segmentId, coreNumber: d.coreNumber }, select: { id: true } });
  if (!row) return { errors: { coreNumber: `ไม่พบ core ${d.coreNumber} ในเส้นทางนี้` } };
  await tx.coreLossRecord.create({ data: { coreAssignmentId: row.id, measuredAt: asDate(d.measuredAt), lossDb: d.lossDb } });
  return { ok: true };
}

/** ลบผลทดสอบที่บันทึกผิด — ต้องเป็นของเส้นทางนี้ */
export async function deleteLossTx(tx: TX, segmentId: string, lossId: string): Promise<Saved> {
  const hit = await tx.coreLossRecord.findUnique({ where: { id: lossId }, select: { coreAssignment: { select: { segmentId: true } } } });
  if (hit?.coreAssignment.segmentId !== segmentId) return { message: "ไม่พบผลทดสอบนี้ อาจถูกลบไปแล้ว" };
  await tx.coreLossRecord.delete({ where: { id: lossId } });
  return { ok: true };
}
