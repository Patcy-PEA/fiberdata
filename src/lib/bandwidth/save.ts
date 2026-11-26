import type { TX } from "@/lib/db";
import type { Saved } from "@/lib/sites/save";
import { syncReservationsTx } from "@/lib/reservations/save";
import { portErrors } from "./port-check";
import type { DeviceInput, PortInput } from "./validate";

/**
 * เขียนข้อมูลอุปกรณ์ Bandwidth / การใช้งาน port — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * เขียนทีละแถว เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

export type { Saved };

const MISSING = { message: "ไม่พบอุปกรณ์นี้ อาจถูกลบไปแล้ว" };

async function siteError(tx: TX, siteId: string) {
  return (await tx.site.findUnique({ where: { id: siteId }, select: { id: true } })) ? null : { siteId: "ไม่พบสถานที่นี้" };
}

export async function createDeviceTx(tx: TX, d: DeviceInput, actor: string): Promise<Saved<{ id: string }>> {
  const bad = await siteError(tx, d.siteId);
  if (bad) return { errors: bad };
  const x = await tx.bandwidthDevice.create({ data: { ...d, createdBy: actor }, select: { id: true } });
  return { ok: true, id: x.id };
}

/** ลดจำนวน port ได้ไม่ต่ำกว่า port สูงสุดที่มีผู้ใช้งาน */
export async function updateDeviceTx(tx: TX, id: string, d: DeviceInput): Promise<Saved> {
  if (!(await tx.bandwidthDevice.findUnique({ where: { id }, select: { id: true } }))) return MISSING;
  const bad = await siteError(tx, d.siteId);
  if (bad) return { errors: bad };
  const top = await tx.bandwidthPort.findFirst({ where: { deviceId: id }, orderBy: { portNo: "desc" }, select: { portNo: true } });
  if (top && d.portCount < top.portNo) return { errors: { portCount: `port ${top.portNo} ยังมีผู้ใช้งาน — ลดจำนวนได้ไม่ต่ำกว่า ${top.portNo} (ย้าย/ล้าง port นั้นก่อน)` } };
  await tx.bandwidthDevice.update({ where: { id }, data: d });
  return { ok: true };
}

/** ลบได้เมื่อไม่มี port ที่ใช้งานอยู่ */
export async function deleteDeviceTx(tx: TX, id: string): Promise<Saved<{ siteId: string }>> {
  const x = await tx.bandwidthDevice.findUnique({ where: { id }, select: { siteId: true, _count: { select: { ports: true } } } });
  if (!x) return MISSING;
  if (x._count.ports) return { message: `อุปกรณ์นี้ยังมี port ที่ใช้งาน ${x._count.ports} port — ล้างการใช้งาน port ก่อนลบ` };
  await tx.bandwidthDevice.delete({ where: { id } });
  return { ok: true, siteId: x.siteId };
}

/** กำหนดผู้ใช้งาน port (สร้างหรือแก้แถวของ port นั้น) */
export async function setPortTx(tx: TX, deviceId: string, portNo: number, d: PortInput, actor: string): Promise<Saved> {
  const dev = await tx.bandwidthDevice.findUnique({ where: { id: deviceId }, select: { portCount: true } });
  if (!dev) return MISSING;
  if (!Number.isInteger(portNo) || portNo < 1 || portNo > dev.portCount) return { message: `อุปกรณ์นี้มี port 1–${dev.portCount}` };
  const bad = await portErrors(tx, d);
  if (bad) return { errors: bad };
  const hit = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true, reservationId: true } });
  if (hit) await tx.bandwidthPort.update({ where: { id: hit.id }, data: { ...d, updatedBy: actor } });
  else await tx.bandwidthPort.create({ data: { ...d, deviceId, portNo, updatedBy: actor } });
  // port ที่จองไว้คง reservationId — ผูกสัญญาแล้วการจองต้องคำนวณสถานะใหม่
  if (hit?.reservationId) await syncReservationsTx(tx, [hit.reservationId]);
  return { ok: true };
}

/** ล้างการใช้งาน → port ว่าง */
export async function clearPortTx(tx: TX, deviceId: string, portNo: number): Promise<Saved> {
  const hit = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true, reservationId: true } });
  if (!hit) return { message: "port นี้ว่างอยู่แล้ว" };
  await tx.bandwidthPort.delete({ where: { id: hit.id } });
  if (hit.reservationId) await syncReservationsTx(tx, [hit.reservationId]);
  return { ok: true };
}

/** ย้ายการใช้งานไป port อื่นที่ว่างในอุปกรณ์เดียวกัน */
export async function movePortTx(tx: TX, deviceId: string, from: number, to: number): Promise<Saved> {
  const dev = await tx.bandwidthDevice.findUnique({ where: { id: deviceId }, select: { portCount: true } });
  if (!dev) return MISSING;
  if (!Number.isInteger(to) || to < 1 || to > dev.portCount) return { errors: { to: `เลือก port 1–${dev.portCount}` } };
  const src = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo: from } }, select: { id: true, reservationId: true } });
  if (!src) return { message: "port นี้ว่างอยู่แล้ว" };
  if (await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo: to } }, select: { id: true } })) return { errors: { to: `port ${to} มีผู้ใช้งานแล้ว` } };
  await tx.bandwidthPort.update({ where: { id: src.id }, data: { portNo: to } });
  if (src.reservationId) await syncReservationsTx(tx, [src.reservationId]);
  return { ok: true };
}
