import type { Prisma } from "@/generated/prisma/client";
import type { TX } from "@/lib/db";
import type { Saved } from "@/lib/fiber/save";
import type { FieldErrors } from "@/lib/fiber/validate";
import { deviceAtRouteEndError, portErrors } from "@/lib/bandwidth/port-check";
import { isHeldCore, planReserveCores, planReservePorts, portOwnerOf, RESERVABLE_CORE_STATUSES, reservationStatus } from "./compute";
import type { PendingUpload } from "@/lib/documents/save";
import type { ReservationInput } from "./validate";

/**
 * เขียนข้อมูลการจอง core/port — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวเขียนทีละแถว (ไม่ใช้ createMany/nested create) เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

const MISSING_SEGMENT = { message: "ไม่พบเส้นทางนี้ อาจถูกลบไปแล้ว" };
const MISSING_RESERVATION = { message: "ไม่พบการจองนี้ อาจถูกลบไปแล้ว" };
const NOT_OPEN = { message: "แก้ไขได้เฉพาะการจองที่ยังเปิดอยู่" };

/** core/port ถูกคนอื่นแย่งไประหว่างอ่านกับเขียน — โยนเพื่อให้ทั้ง transaction ย้อนกลับ (action แปลงเป็นข้อความ) */
export class ReservationConflict extends Error {}

/** core ที่จองได้ต้องยังว่างจริง ณ ตอนเขียน (ไม่ใช่แค่ตอนอ่าน) */
const CLAIMABLE = { status: { in: RESERVABLE_CORE_STATUSES }, serviceLineItemId: null, reservationId: null };

/** คืน core เป็นว่าง (ใช้ทุกที่ที่ปล่อยการจอง) */
export const FREED_CORE = { status: "FREE", serviceLineItemId: null, statusReason: null, usedBy: null, usedSince: null, reservationId: null } as const;

/** ชื่อหน่วยงานที่จะบันทึก — เลือกบริษัท → ใช้ชื่อบริษัทของบริษัท */
async function resolveOrgName(tx: TX, i: ReservationInput): Promise<{ orgName: string } | { errors: FieldErrors }> {
  if (!i.customerId) return { orgName: i.orgName };
  const c = await tx.customer.findUnique({ where: { id: i.customerId }, select: { companyName: true } });
  return c ? { orgName: c.companyName } : { errors: { customerId: "ไม่พบบริษัทนี้" } };
}

const reservationData = (i: ReservationInput, orgName: string) => ({
  requesterName: i.requesterName,
  phone: i.phone,
  orgKind: i.orgKind,
  orgName,
  customerId: i.customerId,
  reason: i.reason,
});

/** observed = พบว่าหน่วยงานภายนอกใช้อยู่แล้ว: ใบยืนยันแล้วทันที (confirmedBy = ผู้บันทึก) core เป็น "ใช้งาน" ไม่ผ่านขั้น กบข. ยืนยัน; รับเฉพาะหน่วยงานภายนอก */
export type CreateOpts = {
  observed?: boolean;
  /** วันที่บริษัทเริ่มใช้งาน (เฉพาะ observed) */ usedSince?: Date;
  /** บันทึกจากหน้าเส้นทาง Bandwidth → port เป็นของเส้นทางนั้น (กรอบเหลือง/จับคู่ปลายทางได้) — อุปกรณ์ต้องอยู่ที่ปลายเส้นทาง */
  routeId?: string;
};
const OBSERVED_EXTERNAL_ONLY = { errors: { orgKind: "บันทึกการใช้งานได้เฉพาะหน่วยงานภายนอก" } } as const;
const observedData = (opts: CreateOpts, actor: string) => (opts.observed ? { observed: true, confirmedAt: new Date(), confirmedBy: actor, usedSince: opts.usedSince ?? null } : {});

export async function createCoreReservationTx(tx: TX, segmentId: string, numbers: number[], input: ReservationInput, actor: string, opts: CreateOpts = {}): Promise<Saved<{ id: string }>> {
  const observed = !!opts.observed;
  if (observed && input.orgKind !== "EXTERNAL") return OBSERVED_EXTERNAL_ONLY;
  const seg = await tx.fiberSegment.findFirst({ where: { id: segmentId, deletedAt: null }, select: { totalCores: true } });
  if (!seg) return MISSING_SEGMENT;
  const org = await resolveOrgName(tx, input);
  if ("errors" in org) return org;
  const rows = await tx.coreAssignment.findMany({ where: { segmentId }, select: { id: true, coreNumber: true, status: true, serviceLineItemId: true, reservationId: true } });
  const planned = planReserveCores(rows, numbers, seg.totalCores);
  if (!planned.ok) return { errors: { cores: planned.error } };

  const r = await tx.reservation.create({ data: { kind: "FIBER", ...reservationData(input, org.orgName), ...observedData(opts, actor), createdBy: actor }, select: { id: true } });
  for (const [i, id] of planned.plan.ids.entries()) {
    const claimed = await tx.coreAssignment.updateMany({ where: { id, ...CLAIMABLE }, data: { status: observed ? "IN_USE" : "RESERVED", reservationId: r.id, statusReason: input.reason, usedBy: org.orgName } });
    if (claimed.count !== 1) throw new ReservationConflict(`core ${numbers[i]} ไม่ว่าง`);
  }
  if (observed) await syncReservationsTx(tx, [r.id]);
  return { ok: true, id: r.id };
}

const MISSING_DEVICE = { message: "ไม่พบอุปกรณ์นี้ อาจถูกลบไปแล้ว" };

export async function createPortReservationTx(tx: TX, deviceId: string, numbers: number[], input: ReservationInput, actor: string, opts: CreateOpts = {}): Promise<Saved<{ id: string }>> {
  const observed = !!opts.observed;
  if (observed && input.orgKind !== "EXTERNAL") return OBSERVED_EXTERNAL_ONLY;
  const dev = await tx.bandwidthDevice.findUnique({ where: { id: deviceId }, select: { portCount: true } });
  if (!dev) return MISSING_DEVICE;
  if (opts.routeId) {
    const end = await deviceAtRouteEndError(tx, opts.routeId, deviceId);
    if (end) return { errors: { ports: end } };
  }
  const org = await resolveOrgName(tx, input);
  if ("errors" in org) return org;
  const used = (await tx.bandwidthPort.findMany({ where: { deviceId }, select: { portNo: true } })).map((p) => p.portNo);
  const planned = planReservePorts(dev.portCount, used, numbers);
  if (!planned.ok) return { errors: { ports: planned.error } };

  const r = await tx.reservation.create({ data: { kind: "BANDWIDTH", ...reservationData(input, org.orgName), ...observedData(opts, actor), createdBy: actor }, select: { id: true } });
  for (const portNo of planned.plan.numbers)
    await tx.bandwidthPort
      .create({ data: { deviceId, portNo, reservationId: r.id, ...portOwnerOf({ ...input, orgName: org.orgName }), routeId: opts.routeId ?? null, note: input.reason, updatedBy: actor } })
      .catch((e: unknown) => {
        // unique [deviceId, portNo]: tx อื่นใช้ port นี้ไประหว่างอ่านกับเขียน
        throw (e as { code?: string }).code === "P2002" ? new ReservationConflict(`port ${portNo} ไม่ว่าง`) : e;
      });
  if (observed) await syncReservationsTx(tx, [r.id]);
  return { ok: true, id: r.id };
}

/** ผูก port ที่จองไว้กับเส้นทางของสัญญา — contractId ต้องมีรายการ Bandwidth ที่ชี้เส้นทางนั้น; อุปกรณ์ต้องอยู่ที่ปลายเส้นทาง; เจ้าของเป็นบริษัท; การจองคำนวณสถานะใหม่ */
export async function bindPortTx(tx: TX, deviceId: string, portNo: number, bind: { routeId: string; contractId: string }, actor: string): Promise<Saved> {
  const p = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true, reservationId: true, contractId: true, reservation: { select: { confirmedAt: true } } } });
  if (!p?.reservationId || p.contractId) return { message: "port นี้ไม่ได้จองไว้" };
  if (!p.reservation?.confirmedAt) return { message: "การจองนี้ยังไม่ได้รับการยืนยันจาก กบข." };
  const end = await deviceAtRouteEndError(tx, bind.routeId, deviceId);
  if (end) return { errors: { deviceId: end } };
  const k = await tx.contract.findUnique({ where: { id: bind.contractId }, select: { customerId: true } });
  if (!k) return { errors: { contractId: "ไม่พบสัญญานี้" } };
  const owner = { status: "IN_USE", ownerType: "CUSTOMER", ownerCustomerId: k.customerId, ownerName: null, contractId: bind.contractId, routeId: bind.routeId } as const;
  const bad = await portErrors(tx, { ...owner, serviceType: null, serviceTypeOther: null, note: null });
  if (bad) return { errors: bad };
  await tx.bandwidthPort.update({ where: { id: p.id }, data: { ...owner, lineOrigin: null, lineDestination: null, updatedBy: actor } });
  await syncReservationsTx(tx, [p.reservationId]);
  return { ok: true };
}

/** แก้ข้อมูลการจองที่ยังเปิด — core/port ที่ยังเปิดตามไปด้วย; รายการที่ผูกสัญญาแล้วไม่แตะ */
/** แก้รายละเอียดการจอง + ยกเลิกจองบางรายการ (remove = id แถว core/port) ใน tx เดียว — เอาออกครบทุกรายการ = การจองเป็น "ยกเลิก" */
export async function updateReservationTx(tx: TX, id: string, input: ReservationInput, remove: string[] = []): Promise<Saved> {
  const r = await tx.reservation.findUnique({ where: { id }, select: { status: true, orgKind: true, confirmedAt: true } });
  if (!r) return MISSING_RESERVATION;
  if (r.status !== "OPEN" && r.status !== "CONFIRMED") return NOT_OPEN;
  // ใบที่ยืนยันแล้ว/พบใช้งานอยู่แล้วเปลี่ยนภายนอก→ภายในไม่ได้ — core ใช้งานจะค้างโดยไม่มีสัญญา (ให้ยกเลิกแล้วบันทึกใหม่)
  if (r.confirmedAt && input.orgKind !== r.orgKind) return { errors: { orgKind: "ใบที่ยืนยันแล้วเปลี่ยนประเภทหน่วยงานไม่ได้ — ยกเลิกแล้วบันทึกใหม่" } };
  const org = await resolveOrgName(tx, input);
  if ("errors" in org) return org;

  await tx.reservation.update({ where: { id }, data: reservationData(input, org.orgName) });
  const cores = await tx.coreAssignment.findMany({ where: { reservationId: id, serviceLineItemId: null, status: { in: ["RESERVED", "IN_USE"] } }, select: { id: true } });
  for (const c of cores) await tx.coreAssignment.update({ where: { id: c.id }, data: { statusReason: input.reason, usedBy: org.orgName } });
  const ports = await tx.bandwidthPort.findMany({ where: { reservationId: id, contractId: null }, select: { id: true } });
  for (const p of ports) await tx.bandwidthPort.update({ where: { id: p.id }, data: portOwnerOf({ ...input, orgName: org.orgName }) });
  for (const itemId of remove) {
    const r = await releaseItemTx(tx, id, itemId);
    // ย้อนทั้ง tx (รวมรายละเอียดที่แก้) — ไม่บันทึกครึ่งเดียว
    if ("message" in r) throw new ReservationConflict(r.message);
  }
  return { ok: true };
}

/** ปล่อยรายการที่ยังเปิดทั้งหมดของการจอง (ที่ผูกสัญญาแล้วคงไว้) */
export async function cancelReservationTx(tx: TX, id: string): Promise<Saved> {
  if (!(await tx.reservation.findUnique({ where: { id }, select: { id: true } }))) return MISSING_RESERVATION;
  for (const c of await tx.coreAssignment.findMany({ where: { reservationId: id, serviceLineItemId: null, status: { in: ["RESERVED", "IN_USE"] } }, select: { id: true } })) await tx.coreAssignment.update({ where: { id: c.id }, data: FREED_CORE });
  for (const p of await tx.bandwidthPort.findMany({ where: { reservationId: id, contractId: null }, select: { id: true } })) await tx.bandwidthPort.delete({ where: { id: p.id } });
  await syncReservationsTx(tx, [id]);
  return { ok: true };
}

/** ปล่อย core หรือ port 1 รายการของการจอง (itemId = id ของแถว) — เฉพาะที่ยังเปิด */
export async function releaseItemTx(tx: TX, reservationId: string, itemId: string): Promise<Saved> {
  const core = await tx.coreAssignment.findFirst({ where: { id: itemId, reservationId, serviceLineItemId: null, status: { in: ["RESERVED", "IN_USE"] } }, select: { id: true } });
  const port = core ? null : await tx.bandwidthPort.findFirst({ where: { id: itemId, reservationId, contractId: null }, select: { id: true } });
  if (core) await tx.coreAssignment.update({ where: { id: core.id }, data: FREED_CORE });
  else if (port) await tx.bandwidthPort.delete({ where: { id: port.id } });
  else return { message: "ไม่พบรายการนี้ในการจอง หรือผูกสัญญาไปแล้ว" };
  await syncReservationsTx(tx, [reservationId]);
  return { ok: true };
}

/** ย้ายการจอง core จากเลข from ไป to (ต้องว่างและไม่ผูกสัญญา) */
export async function moveReservedCoreTx(tx: TX, segmentId: string, from: number, to: number): Promise<Saved> {
  const seg = await tx.fiberSegment.findFirst({ where: { id: segmentId, deletedAt: null }, select: { totalCores: true } });
  if (!seg) return MISSING_SEGMENT;
  if (!Number.isInteger(to) || to < 1 || to > seg.totalCores) return { message: `เส้นทางนี้มี core 1–${seg.totalCores}` };
  const src = await tx.coreAssignment.findFirst({ where: { segmentId, coreNumber: from }, select: { id: true, status: true, reservationId: true, statusReason: true, usedBy: true } });
  if (src?.status === "IN_USE" && src.reservationId) return { message: "ย้ายเลขได้เฉพาะการจองที่รอยืนยัน" };
  if (src?.status !== "RESERVED" || !src.reservationId) return { message: `core ${from} ไม่ได้ถูกจองไว้` };
  const dst = await tx.coreAssignment.findFirst({ where: { segmentId, coreNumber: to }, select: { id: true, status: true, serviceLineItemId: true, reservationId: true } });
  if (!dst || dst.status !== "FREE" || dst.serviceLineItemId || dst.reservationId) return { message: `core ${to} ไม่ว่าง` };

  const claimed = await tx.coreAssignment.updateMany({ where: { id: dst.id, ...CLAIMABLE }, data: { status: "RESERVED", reservationId: src.reservationId, statusReason: src.statusReason, usedBy: src.usedBy } });
  if (claimed.count !== 1) throw new ReservationConflict(`core ${to} ไม่ว่าง`);
  const released = await tx.coreAssignment.updateMany({ where: { id: src.id, status: "RESERVED", reservationId: src.reservationId }, data: FREED_CORE });
  if (released.count !== 1) throw new ReservationConflict(`core ${from} ไม่ได้ถูกจองไว้`);
  return { ok: true };
}

/**
 * คำนวณสถานะการจองใหม่จากรายการที่ผูกอยู่ — open (core จอง + port ยังไม่ผูกสัญญา) / bound (core ใช้งาน + port ผูกสัญญาแล้ว)
 * contractId = สัญญาของรายการที่ผูก; เขียนเมื่อค่าเปลี่ยนเท่านั้น
 */
const NOT_PENDING = { message: "การจองนี้ไม่ได้รอยืนยันแล้ว (ยืนยัน/ยกเลิก/ผูกสัญญาไปแล้ว)" } as const;
/** ใบที่ยังรอยืนยันจริง ณ ตอนเขียน */
const PENDING_ROW = (id: string) => ({ id, status: "OPEN" as const, confirmedAt: null, decisionNote: null });

/**
 * กบข./กดส. ยืนยันการจอง (ทั้งใบ) — ภายนอก: core จอง → ใช้งาน (ไม่มีสัญญา คงการจอง) port คงไว้;
 * ภายใน: core → กฟภ.ใช้เอง และล้าง reservationId ทั้ง core/port (กลายเป็นรายการปกติ)
 * core ที่อ่านได้ต้องยังเป็น "จอง" ของใบนี้ตอนเขียน ไม่งั้นโยน ReservationConflict ย้อนทั้ง tx
 */
export async function confirmReservationTx(tx: TX, id: string, actor: string, connectDate: Date | null = null): Promise<Saved> {
  const r = await tx.reservation.findUnique({ where: { id }, select: { status: true, confirmedAt: true, orgKind: true } });
  if (!r) return MISSING_RESERVATION;
  if (r.status !== "OPEN" || r.confirmedAt) return NOT_PENDING;
  // ยึดใบก่อนด้วย update แบบมีเงื่อนไข (row lock) — คนที่สองที่ยืนยัน/ไม่รับ/ยกเลิกพร้อมกันได้ 0 แถว
  const won = await tx.reservation.updateMany({ where: PENDING_ROW(id), data: { confirmedAt: new Date(), confirmedBy: actor, connectDate } });
  if (won.count !== 1) return NOT_PENDING;
  const ids = (await tx.coreAssignment.findMany({ where: { reservationId: id, status: "RESERVED" }, select: { id: true } })).map((c) => c.id);
  const internal = r.orgKind === "INTERNAL";
  const moved = await tx.coreAssignment.updateMany({
    where: { id: { in: ids }, reservationId: id, status: "RESERVED" },
    data: internal ? { status: "PEA_INTERNAL", reservationId: null } : { status: "IN_USE" },
  });
  if (moved.count !== ids.length) throw new ReservationConflict("core ของการจองนี้ถูกเปลี่ยนไประหว่างยืนยัน — โหลดหน้าใหม่แล้วลองอีกครั้ง");
  if (internal) await tx.bandwidthPort.updateMany({ where: { reservationId: id, contractId: null }, data: { reservationId: null } });
  await syncReservationsTx(tx, [id]);
  return { ok: true };
}

/**
 * กบข./กดส. บันทึกว่าเชื่อมต่อใช้งานแล้ว (ใบภายนอกที่ยืนยันแล้ว รอเชื่อมต่อใช้งาน) — เก็บวันที่เชื่อมต่อจริง และเปลี่ยนเป็นใบ "ใช้งานอยู่ รอผูกสัญญา" (observed)
 * core/port คงเดิม (ยืนยันแล้ว = ใช้งาน) เปลี่ยนแค่ธงกับวันที่
 */
export async function connectReservationTx(tx: TX, id: string, connectedAt: Date): Promise<Saved> {
  const r = await tx.reservation.findUnique({ where: { id }, select: { status: true, orgKind: true, observed: true, noContract: true } });
  if (!r) return MISSING_RESERVATION;
  if (r.status !== "CONFIRMED" || r.orgKind !== "EXTERNAL" || r.observed || r.noContract) return { message: "ใบนี้ไม่ได้อยู่ในสถานะรอเชื่อมต่อใช้งาน — โหลดหน้าใหม่แล้วลองอีกครั้ง" };
  const won = await tx.reservation.updateMany({ where: { id, status: "CONFIRMED", orgKind: "EXTERNAL", observed: false, noContract: false }, data: { observed: true, connectedAt } });
  if (won.count !== 1) return { message: "ใบนี้ถูกเปลี่ยนไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง" };
  return { ok: true };
}

/** กบข./กดส. ไม่รับการจองที่ยังรอยืนยัน — คืน core/port ทั้งใบ เก็บเหตุผล (ผู้ตัดสินอยู่ใน audit log) */
export async function rejectReservationTx(tx: TX, id: string, note: string): Promise<Saved> {
  const why = note.trim();
  if (!why) return { message: "ระบุเหตุผลที่ไม่รับ" };
  const r = await tx.reservation.findUnique({ where: { id }, select: { status: true, confirmedAt: true } });
  if (!r) return MISSING_RESERVATION;
  if (r.status !== "OPEN" || r.confirmedAt) return NOT_PENDING;
  const won = await tx.reservation.updateMany({ where: PENDING_ROW(id), data: { decisionNote: why } });
  if (won.count !== 1) return NOT_PENDING;
  const ids = (await tx.coreAssignment.findMany({ where: { reservationId: id, status: "RESERVED" }, select: { id: true } })).map((c) => c.id);
  const freed = await tx.coreAssignment.updateMany({ where: { id: { in: ids }, reservationId: id, status: "RESERVED" }, data: FREED_CORE });
  if (freed.count !== ids.length) throw new ReservationConflict("core ของการจองนี้ถูกเปลี่ยนไประหว่างไม่รับ — โหลดหน้าใหม่แล้วลองอีกครั้ง");
  await tx.bandwidthPort.deleteMany({ where: { reservationId: id, contractId: null } });
  await syncReservationsTx(tx, [id]);
  return { ok: true };
}

/**
 * บริษัทใช้ core/port นี้โดยไม่อยู่ในกลุ่มที่ต้องทำสัญญา — เฉพาะใบภายนอกที่ยืนยันแล้ว (CONFIRMED = ยังไม่ผูกสัญญา)
 * on=true ต้องมีเหตุผล; on=false = ยกเลิกการยกเว้น (กลับไปรอผูกสัญญา) — core/port และการจองคงเดิมทุกอย่าง เปลี่ยนแค่ธง
 */
export async function setNoContractTx(tx: TX, id: string, on: boolean, reason: string): Promise<Saved> {
  const why = reason.trim();
  if (on && !why) return { errors: { note: "ระบุเหตุผลที่ไม่ต้องทำสัญญา" } };
  const r = await tx.reservation.findUnique({ where: { id }, select: { status: true, orgKind: true, noContract: true } });
  if (!r) return MISSING_RESERVATION;
  if (r.status !== "CONFIRMED" || r.orgKind !== "EXTERNAL") return { message: "ตั้งได้เฉพาะใบของหน่วยงานภายนอกที่ยืนยันแล้วและยังไม่ผูกสัญญา" };
  if (r.noContract === on) return { message: on ? "ใบนี้ตั้งเป็นไม่ต้องทำสัญญาไว้แล้ว" : "ใบนี้รอผูกสัญญาอยู่แล้ว" };
  // เงื่อนไขซ้ำที่ where — ใบที่ผูกสัญญา/ยกเลิก/ตั้งซ้ำพร้อมกันได้ 0 แถว
  const won = await tx.reservation.updateMany({ where: { id, status: "CONFIRMED", orgKind: "EXTERNAL", noContract: !on }, data: { noContract: on, noContractReason: on ? why : null } });
  if (won.count !== 1) return { message: "ใบนี้ถูกเปลี่ยนไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง" };
  return { ok: true };
}

/** แนบเอกสารกับใบจอง (ใช้ร่วมทั้งใบ) — แนบได้ทุกสถานะที่ใบยังมีอยู่ */
export async function attachReservationFileTx(tx: TX, reservationId: string, file: PendingUpload, title: string | null, uploadedBy: string): Promise<Saved<{ id: string }>> {
  if (!(await tx.reservation.findUnique({ where: { id: reservationId }, select: { id: true } }))) return MISSING_RESERVATION;
  const doc = await tx.document.create({
    data: { kind: "OTHER", title, fileKey: file.key, fileName: file.fileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, uploadedBy, reservationId },
    select: { id: true },
  });
  return { ok: true, id: doc.id };
}

const NO_FILE = { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" } as const;

/** แก้คำอธิบายของเอกสารแนบ (ไฟล์เองไม่เปลี่ยน) */
export async function updateReservationFileTx(tx: TX, reservationId: string, documentId: string, title: string | null): Promise<Saved> {
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { reservationId: true } });
  if (doc?.reservationId !== reservationId) return NO_FILE;
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}

/** ลบเอกสารแนบของใบจอง — คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteReservationFileTx(tx: TX, reservationId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { reservationId: true, fileKey: true } });
  if (doc?.reservationId !== reservationId) return NO_FILE;
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}

export async function syncReservationsTx(tx: TX, ids: string[]): Promise<void> {
  for (const id of ids) {
    const r = await tx.reservation.findUnique({
      where: { id },
      select: {
        status: true,
        contractId: true,
        orgKind: true,
        confirmedAt: true,
        cores: { select: { status: true, reservationId: true, serviceLineItemId: true, serviceLineItem: { select: { phase: { select: { revision: { select: { contractId: true } } } } } } } },
        ports: { select: { contractId: true } },
      },
    });
    if (!r) continue;
    const bound: (string | null)[] = [
      ...r.cores.filter((c) => c.status === "IN_USE" && c.serviceLineItemId).map((c) => c.serviceLineItem?.phase.revision.contractId ?? null),
      ...r.ports.filter((p) => p.contractId).map((p) => p.contractId),
    ];
    const held = r.cores.filter(isHeldCore).length + r.ports.filter((p) => !p.contractId).length;
    const status = reservationStatus({ held, bound: bound.length, confirmed: r.confirmedAt != null, internal: r.orgKind === "INTERNAL", current: r.status });
    // LINKED ที่สัญญาจบแล้ว (ไม่เหลือรายการ) คงสัญญาเดิมไว้เป็นประวัติ
    const contractId = bound.length || status !== "LINKED" ? (bound.find((c) => c) ?? null) : r.contractId;
    if (status !== r.status || contractId !== r.contractId) await tx.reservation.update({ where: { id }, data: { status, contractId } });
  }
}

/** reservationId (ไม่ซ้ำ ไม่รวมว่าง) ของ port ที่ตรงเงื่อนไข — เรียกก่อนแก้/ลบ port เพื่อ sync หลังเขียน */
export async function reservationIdsOfPortsTx(tx: TX, where: Prisma.BandwidthPortWhereInput): Promise<string[]> {
  const rows = await tx.bandwidthPort.findMany({ where: { ...where, reservationId: { not: null } }, select: { reservationId: true }, distinct: ["reservationId"] });
  return rows.map((r) => r.reservationId!);
}

/** reservationId (ไม่ซ้ำ ไม่รวมว่าง) ของ core ที่ตรงเงื่อนไข — เรียกก่อนอัปเดตเพื่อ sync หลังอัปเดต */
export async function reservationIdsOfCoresTx(tx: TX, where: Prisma.CoreAssignmentWhereInput): Promise<string[]> {
  const rows = await tx.coreAssignment.findMany({ where: { ...where, reservationId: { not: null } }, select: { reservationId: true }, distinct: ["reservationId"] });
  return rows.map((r) => r.reservationId!);
}
