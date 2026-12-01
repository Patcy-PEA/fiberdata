import { routeKey } from "@/lib/contracts/routes";
import type { TX } from "@/lib/db";
import { planLineCores, planResize, resolveRegionId, type CoreRow } from "./compute";
import type { PendingUpload } from "@/lib/documents/save";
import { FREED_CORE, reservationIdsOfCoresTx, syncReservationsTx } from "@/lib/reservations/save";
import type { CoreStatusInput, FieldErrors, OtdrInput, SegmentInput } from "./validate";

/**
 * เขียนข้อมูลเส้นทาง / core / ผล OTDR — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวเขียนทีละแถว (ไม่ใช้ createMany/nested create) เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

export type Saved<T = object> = ({ ok: true } & T) | { errors: FieldErrors } | { message: string };

const MISSING = { message: "ไม่พบเส้นทางนี้ อาจถูกลบไปแล้ว" };

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** เส้นทางที่ยังไม่ถูกลบ — เส้นทางที่ลบแล้วแก้ไขอะไรไม่ได้ */
const live = (tx: TX, id: string) => tx.fiberSegment.findFirst({ where: { id, deletedAt: null }, select: { id: true, totalCores: true } });

const coreRows = (tx: TX, segmentId: string): Promise<CoreRow[]> =>
  tx.coreAssignment.findMany({ where: { segmentId }, select: { id: true, coreNumber: true, status: true, serviceLineItemId: true, reservationId: true } });

/** เขตที่เลือกต้องมีจริง; ไม่เลือกเขต → หาจากจังหวัด/อำเภอ */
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
  const all = await tx.fiberSegment.findMany({ where: { deletedAt: null }, select: { id: true, nodeA: true, nodeB: true, cableType: true } });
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
  if (!(await live(tx, id))) return MISSING;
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

/**
 * ลบเส้นทาง — ต้องจัดการก่อน: สัญญาที่ใช้งานอยู่ (ฉบับแก้ไขล่าสุด สถานะใช้งาน) ต้องไม่ใช้เส้นทางนี้แล้ว
 * และ core ที่ กบท. ตั้งสถานะเอง (จอง/กฟภ.ใช้เอง/ชำรุด) ต้องปรับเป็นว่าง
 * ไม่มีอะไรอ้างถึงเลย → ลบแถวจริง; สัญญาฉบับเก่า/สัญญาที่สิ้นสุดแล้ว หรือไฟล์แนบยังอ้างถึง → ซ่อน (deletedAt) เก็บไว้เป็นประวัติ
 */
export async function deleteSegmentTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>> {
  const s = await tx.fiberSegment.findFirst({
    where: { id, deletedAt: null },
    select: {
      _count: { select: { lineItems: true, documents: true, costShares: true } },
      lineItems: {
        select: {
          phase: {
            select: { revision: { select: { id: true, contract: { select: { contractNo: true, status: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { id: true } } } } } } },
          },
        },
      },
    },
  });
  if (!s) return MISSING;
  const revs = s.lineItems.map((l) => l.phase.revision);
  const active = [...new Set(revs.filter((r) => r.contract.status === "ACTIVE" && r.contract.revisions[0]?.id === r.id).map((r) => r.contract.contractNo))];
  if (active.length) return { message: `ลบไม่ได้ — สัญญาที่ใช้งานอยู่ยังใช้เส้นทางนี้ (${active.join(", ")}) แก้ไขสัญญาให้ไม่ใช้เส้นทางนี้ก่อน` };
  const rows = await coreRows(tx, id);
  const held = rows.filter((r) => r.coreNumber != null && !r.serviceLineItemId && r.status !== "FREE").map((r) => r.coreNumber);
  if (held.length) return { message: `ลบไม่ได้ — core ${held.join(", ")} ยังมีสถานะที่ตั้งไว้ ปรับเป็นว่างก่อน` };

  if (s._count.lineItems || s._count.costShares || s._count.documents) {
    await tx.fiberSegment.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true, hidden: true };
  }
  await tx.coreLossRecord.deleteMany({ where: { coreAssignment: { segmentId: id } } });
  for (const r of rows) await tx.coreAssignment.delete({ where: { id: r.id } });
  await tx.fiberSegment.delete({ where: { id } });
  return { ok: true, hidden: false };
}

/** กบท. กำหนดสถานะราย core — เฉพาะ core ที่ไม่ได้ผูกกับสัญญา */
export async function setCoreStatusTx(tx: TX, segmentId: string, coreNumber: number, d: CoreStatusInput): Promise<Saved> {
  const seg = await live(tx, segmentId);
  if (!seg) return MISSING;
  if (!Number.isInteger(coreNumber) || coreNumber < 1 || coreNumber > seg.totalCores) return { message: `เส้นทางนี้มี core 1–${seg.totalCores}` };
  const row = await tx.coreAssignment.findFirst({ where: { segmentId, coreNumber }, select: { id: true, serviceLineItemId: true, reservationId: true } });
  if (row?.serviceLineItemId) return { message: `core ${coreNumber} ใช้งานตามสัญญาอยู่ — เปลี่ยนได้จากการแก้ไขสัญญา` };
  // core ของการจองเปลี่ยนที่นี่ไม่ได้ ไม่งั้น reservationId ค้างและการจองไม่ตามไป
  if (row?.reservationId) return { message: `core ${coreNumber} ถูกจองอยู่ — ยกเลิกจอง core นี้ก่อน (ไม่ใช่เปลี่ยนสถานะที่นี่)` };
  if (row) await tx.coreAssignment.update({ where: { id: row.id }, data: d });
  else await tx.coreAssignment.create({ data: { segmentId, coreNumber, ...d } });
  return { ok: true };
}

/** กำหนดสถานะหลาย core พร้อมกัน — ตรวจครบทุก core ก่อนเขียน ถ้ามี core ใดเปลี่ยนไม่ได้จะไม่เปลี่ยนเลยสักแกน */
export async function setCoreStatusesTx(tx: TX, segmentId: string, numbers: number[], d: CoreStatusInput): Promise<Saved> {
  const seg = await live(tx, segmentId);
  if (!seg) return MISSING;
  if (!numbers.length) return { message: "ยังไม่ได้เลือก core" };
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > seg.totalCores)) return { message: `เส้นทางนี้มี core 1–${seg.totalCores}` };
  const rows = new Map((await tx.coreAssignment.findMany({ where: { segmentId, coreNumber: { in: numbers } }, select: { id: true, coreNumber: true, serviceLineItemId: true, reservationId: true } })).map((r) => [r.coreNumber!, r]));
  const blocked = numbers.filter((n) => rows.get(n)?.serviceLineItemId || rows.get(n)?.reservationId);
  if (blocked.length) return { message: `core ${blocked.join(", ")} ใช้งานตามสัญญาหรือถูกจองอยู่ — เปลี่ยนสถานะที่นี่ไม่ได้ เอาออกจากที่เลือกก่อน` };
  for (const n of numbers) {
    const row = rows.get(n);
    if (row) await tx.coreAssignment.update({ where: { id: row.id }, data: d });
    else await tx.coreAssignment.create({ data: { segmentId, coreNumber: n, ...d } });
  }
  return { ok: true };
}

/** กบข./กดส. ระบุเลข core จริงทั้งชุดของรายการบริการ 1 รายการ (เลขที่ไม่ได้เลือกแล้วคืนเป็นว่าง ที่ยังขาดคงเป็นรอระบุ) */
export async function assignLineCoresTx(tx: TX, segmentId: string, lineItemId: string, numbers: number[]): Promise<Saved> {
  const seg = await live(tx, segmentId);
  if (!seg) return MISSING;
  const planned = planLineCores(await coreRows(tx, segmentId), lineItemId, numbers, seg.totalCores);
  if (!planned.ok) return { errors: { cores: planned.error } };
  const { claim, release, removePending, createPending } = planned.plan;

  const reservations = await reservationIdsOfCoresTx(tx, { id: { in: [...release, ...claim] } });
  for (const id of release) await tx.coreAssignment.update({ where: { id }, data: FREED_CORE });
  // claim คง reservationId ไว้ → การจองเป็น LINKED
  for (const id of claim) await tx.coreAssignment.update({ where: { id }, data: { status: "IN_USE", serviceLineItemId: lineItemId, statusReason: null, usedBy: null } });
  for (const id of removePending) await tx.coreAssignment.delete({ where: { id } });
  for (let i = 0; i < createPending; i++) await tx.coreAssignment.create({ data: { segmentId, serviceLineItemId: lineItemId, status: "PENDING", coreNumber: null } });
  await syncReservationsTx(tx, reservations);
  return { ok: true };
}

/**
 * กบข./กดส. บันทึกผลทดสอบ OTDR 1 ครั้ง: ไฟล์ผล (Document OTDR_RESULT) + วันที่ทดสอบ + ค่า Loss ราย core (ไม่บังคับ)
 * ไฟล์ต้องเก็บใน storage แล้ว — ถ้า tx ล้ม ผู้เรียกลบไฟล์ทิ้ง
 */
export async function addOtdrTx(tx: TX, segmentId: string, d: OtdrInput, file: PendingUpload, uploadedBy: string): Promise<Saved<{ id: string }>> {
  if (!(await live(tx, segmentId))) return MISSING;
  const cores = new Map(
    (await tx.coreAssignment.findMany({ where: { segmentId, coreNumber: { in: d.losses.map((l) => l.coreNumber) } }, select: { id: true, coreNumber: true } })).map((c) => [c.coreNumber!, c.id]),
  );
  const errors: FieldErrors = {};
  d.losses.forEach((l, i) => {
    if (!cores.has(l.coreNumber)) errors[`losses.${i}`] = `ไม่พบ core ${l.coreNumber} ในเส้นทางนี้`;
  });
  if (Object.keys(errors).length) return { errors };

  const doc = await tx.document.create({
    data: {
      kind: "OTDR_RESULT",
      fileKey: file.key,
      fileName: file.fileName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      uploadedBy,
      measuredAt: asDate(d.measuredAt),
      fiberSegmentId: segmentId,
    },
    select: { id: true },
  });
  for (const l of d.losses)
    await tx.coreLossRecord.create({ data: { coreAssignmentId: cores.get(l.coreNumber)!, measuredAt: asDate(d.measuredAt), lossDb: l.lossDb, documentId: doc.id } });
  return { ok: true, id: doc.id };
}

/** ลบผล OTDR ทั้งครั้ง (ไฟล์ + ค่า Loss ที่บันทึกพร้อมไฟล์) — คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteOtdrTx(tx: TX, segmentId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  if (!(await live(tx, segmentId))) return MISSING;
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { fiberSegmentId: true, kind: true, fileKey: true } });
  if (!doc || doc.fiberSegmentId !== segmentId || doc.kind !== "OTDR_RESULT") return { message: "ไม่พบผลทดสอบนี้ อาจถูกลบไปแล้ว" };
  await tx.coreLossRecord.deleteMany({ where: { documentId } });
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}

/** กบท. แนบไฟล์เอกสาร/รูปที่เกี่ยวข้องกับเส้นทาง */
export async function attachSegmentFileTx(tx: TX, segmentId: string, file: PendingUpload, title: string | null, uploadedBy: string): Promise<Saved<{ id: string }>> {
  if (!(await live(tx, segmentId))) return MISSING;
  const doc = await tx.document.create({
    data: { kind: "OTHER", title, fileKey: file.key, fileName: file.fileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, uploadedBy, fiberSegmentId: segmentId },
    select: { id: true },
  });
  return { ok: true, id: doc.id };
}

/** กบท. ลบไฟล์แนบของเส้นทาง (ไม่ใช่ผล OTDR) — คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteSegmentFileTx(tx: TX, segmentId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  if (!(await live(tx, segmentId))) return MISSING;
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { fiberSegmentId: true, kind: true, fileKey: true } });
  if (!doc || doc.fiberSegmentId !== segmentId || doc.kind === "OTDR_RESULT") return { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" };
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}

/** กบท. แก้คำอธิบายของไฟล์แนบของเส้นทาง (ไม่ใช่ผล OTDR; ไฟล์เองไม่เปลี่ยน) — บันทึก audit อัตโนมัติจาก extension */
export async function updateSegmentFileTx(tx: TX, segmentId: string, documentId: string, title: string | null): Promise<Saved> {
  if (!(await live(tx, segmentId))) return MISSING;
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { fiberSegmentId: true, kind: true } });
  if (!doc || doc.fiberSegmentId !== segmentId || doc.kind === "OTDR_RESULT") return { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" };
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}

/** ลบค่า Loss ที่บันทึกไว้โดยไม่มีไฟล์ (ข้อมูลเดิม) — ต้องเป็นของเส้นทางนี้ */
export async function deleteLossTx(tx: TX, segmentId: string, lossId: string): Promise<Saved> {
  if (!(await live(tx, segmentId))) return MISSING;
  const hit = await tx.coreLossRecord.findUnique({ where: { id: lossId }, select: { coreAssignment: { select: { segmentId: true } } } });
  if (hit?.coreAssignment.segmentId !== segmentId) return { message: "ไม่พบผลทดสอบนี้ อาจถูกลบไปแล้ว" };
  await tx.coreLossRecord.delete({ where: { id: lossId } });
  return { ok: true };
}
