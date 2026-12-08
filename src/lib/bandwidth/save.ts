import { randomUUID } from "node:crypto";
import type { TX } from "@/lib/db";
import type { Saved } from "@/lib/sites/save";
import { syncReservationsTx } from "@/lib/reservations/save";
import { portErrors } from "./port-check";
import { findBandwidthRoute } from "./route-key";
import { DEFAULT_PORTS, NEW_DEVICE_PREFIX } from "./standard";
import { type DeviceInput, type PortInput, type RouteInput } from "./validate";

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
  const hit = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true, reservationId: true, routeId: true, pairKey: true } });
  // ย้ายไปเส้นทางอื่น/ชำรุด (routeId เปลี่ยน) → ไม่ใช่คู่ของวงจรเดิมแล้ว
  const unpair = hit?.pairKey && hit.routeId !== d.routeId ? { pairKey: null } : {};
  // การบันทึกของผู้ใช้แทนที่ข้อความวงจรเดิม (lineOrigin/lineDestination) — ไม่ล้างจะถูก backfill จับคู่ผูกเส้นทางซ้ำตามข้อความเก่า
  const legacy = { lineOrigin: null, lineDestination: null };
  if (hit) await tx.bandwidthPort.update({ where: { id: hit.id }, data: { ...d, ...legacy, ...unpair, updatedBy: actor } });
  else await tx.bandwidthPort.create({ data: { ...d, ...legacy, deviceId, portNo, updatedBy: actor } });
  // port ที่จองไว้คง reservationId — ผูกสัญญาแล้วการจองต้องคำนวณสถานะใหม่
  if (hit?.reservationId) await syncReservationsTx(tx, [hit.reservationId]);
  return { ok: true };
}

/**
 * เพิ่ม/แก้ port จากหน้าเส้นทาง: เพิ่มใหม่ (isNew) ห้ามทับ port ที่มีผู้ใช้แล้ว; แก้ไข (!isNew) ต้องเป็น port ของเส้นทางนี้เท่านั้น
 * (กัน action ถูกเรียกแก้ port ของเส้นทางอื่น/ของคนอื่นผ่านหน้านี้) — ส่วนที่เหลือตรวจใน setPortTx (รวมเส้นทางที่ซ่อน)
 */
/**
 * อุปกรณ์เริ่มต้นของเส้นทาง: Access Switch ที่สถานที่ปลายเส้นทาง (ใช้ตัวที่มีอยู่แล้วก่อน ไม่มีค่อยสร้าง 48 port ตามมาตรฐาน กฟภ.)
 * ใช้ตอนกำหนด port ครั้งแรกของเส้นทางที่ยังไม่มีอุปกรณ์ — siteId ต้องเป็นปลายที่ผูกสถานที่ของเส้นทางนี้เท่านั้น
 */
export async function ensureRouteDeviceTx(tx: TX, routeId: string, siteId: string, actor: string): Promise<Saved<{ id: string }>> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true, destinationSiteId: true, deletedAt: true } });
  if (!r || r.deletedAt) return { errors: { routeId: "ไม่พบเส้นทางนี้ในทะเบียน หรือถูกซ่อนแล้ว" } };
  if (siteId !== r.originSiteId && siteId !== r.destinationSiteId) return { errors: { deviceId: "สถานที่นี้ไม่ใช่ปลายของเส้นทาง" } };
  const have = await tx.bandwidthDevice.findFirst({ where: { siteId, kind: "ACCESS_SWITCH" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (have) return { ok: true, id: have.id };
  return createDeviceTx(tx, { siteId, kind: "ACCESS_SWITCH", name: "OT Switch", portCount: DEFAULT_PORTS.ACCESS_SWITCH, note: "สร้างอัตโนมัติจากการกำหนด port ของเส้นทาง" }, actor);
}

export async function saveRoutePortTx(tx: TX, routeId: string, isNew: boolean, deviceId: string, portNo: number, d: PortInput, actor: string): Promise<Saved> {
  if (deviceId.startsWith(NEW_DEVICE_PREFIX)) {
    const dev = await ensureRouteDeviceTx(tx, routeId, deviceId.slice(NEW_DEVICE_PREFIX.length), actor);
    if (!("ok" in dev)) return dev;
    deviceId = dev.id;
  }
  const hit = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { routeId: true, status: true } });
  // port ที่ชำรุด/จองตั้งสถานะทับได้จากทุกเส้นทาง (เช่น ปลดชำรุดแล้วใช้งาน); port ที่มีผู้ใช้แล้ว (IN_USE) แก้ได้เฉพาะของเส้นทางนี้
  if (isNew && hit?.status === "IN_USE") return { errors: { portNo: `port ${portNo} มีผู้ใช้งานแล้ว` } };
  if (!isNew && (!hit || (hit.status === "IN_USE" && hit.routeId !== routeId))) return { errors: { portNo: `port ${portNo} ไม่ใช่ port ของเส้นทางนี้ — แก้ไขไม่ได้` } };
  return setPortTx(tx, deviceId, portNo, d, actor);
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

const ROUTE_MISSING = { message: "ไม่พบเส้นทางนี้ อาจถูกลบไปแล้ว" };
const ROUTE_EXISTS = { origin: "มีเส้นทางนี้อยู่แล้วในทะเบียน (ต้นทาง–ปลายทางเดียวกัน ไม่สนทิศทาง/เว้นวรรค/ตัวพิมพ์)" };

/** สถานที่/เขตที่ผูกต้องมีอยู่จริง */
async function routeLinkErrors(tx: TX, d: RouteInput) {
  const errors: Record<string, string> = {};
  for (const k of ["originSiteId", "destinationSiteId"] as const) {
    const bad = d[k] && (await siteError(tx, d[k]));
    if (bad) errors[k] = bad.siteId;
  }
  if (d.regionId && !(await tx.region.findUnique({ where: { id: d.regionId }, select: { id: true } }))) errors.regionId = "ไม่พบเขตนี้";
  return Object.keys(errors).length ? errors : null;
}

/** สร้างเส้นทาง — key ซ้ำกับเส้นที่ใช้อยู่ = error; ซ้ำกับเส้นที่ซ่อนอยู่ = นำกลับมาใช้ (ไม่สร้างแถวใหม่) */
export async function createRouteTx(tx: TX, d: RouteInput, actor: string): Promise<Saved<{ id: string }>> {
  void actor; // BandwidthRoute ไม่มีคอลัมน์ createdBy — ผู้กระทำอยู่ใน audit log
  const bad = await routeLinkErrors(tx, d);
  if (bad) return { errors: bad };
  const all = await tx.bandwidthRoute.findMany({ select: { id: true, origin: true, destination: true, deletedAt: true } });
  if (findBandwidthRoute(all.filter((r) => !r.deletedAt), d.origin, d.destination)) return { errors: ROUTE_EXISTS };
  const hidden = findBandwidthRoute(all, d.origin, d.destination);
  if (hidden) {
    await tx.bandwidthRoute.update({ where: { id: hidden.id }, data: { ...d, deletedAt: null } });
    return { ok: true, id: hidden.id };
  }
  const x = await tx.bandwidthRoute.create({ data: d, select: { id: true } });
  return { ok: true, id: x.id };
}

/** แก้เส้นทาง — เปลี่ยนชื่อให้ key ชนเส้นทางอื่น (รวมที่ซ่อน) = error ไม่รวมให้ */
export async function updateRouteTx(tx: TX, id: string, d: RouteInput): Promise<Saved> {
  if (!(await tx.bandwidthRoute.findUnique({ where: { id }, select: { id: true } }))) return ROUTE_MISSING;
  const bad = await routeLinkErrors(tx, d);
  if (bad) return { errors: bad };
  const others = await tx.bandwidthRoute.findMany({ where: { id: { not: id } }, select: { origin: true, destination: true } });
  if (findBandwidthRoute(others, d.origin, d.destination)) return { errors: ROUTE_EXISTS };
  await tx.bandwidthRoute.update({ where: { id }, data: d });
  return { ok: true };
}

/** ลบเส้นทาง — ไม่มีรายการสัญญา/port อ้าง = ลบจริง; มีอ้าง = ซ่อน (deletedAt) เพื่อให้สัญญา/port เดิมยังแสดงชื่อได้ */
export async function deleteRouteTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>> {
  if (!(await tx.bandwidthRoute.findUnique({ where: { id }, select: { id: true } }))) return ROUTE_MISSING;
  const used = (await tx.serviceLineItem.count({ where: { bandwidthRouteId: id } })) + (await tx.bandwidthPort.count({ where: { routeId: id } }));
  if (used) {
    await tx.bandwidthRoute.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true, hidden: true };
  }
  await tx.bandwidthRoute.delete({ where: { id } });
  return { ok: true, hidden: false };
}

/**
 * จับคู่ port ต้นทาง ↔ ปลายทาง เป็นวงจรเดียว — ทั้งสอง port ต้องเป็นของเส้นทางนี้ และอยู่ที่อุปกรณ์ของปลายนั้น
 * คู่เดิมของแต่ละ port ถูกแยกออก (อีกฝั่งกลายเป็น ยังไม่มีคู่); เขียนทีละแถวให้ audit log บันทึกครบ
 */
export async function pairPortsTx(tx: TX, routeId: string, aId: string, zId: string, actor: string): Promise<Saved> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true, destinationSiteId: true, destination: true, deletedAt: true } });
  if (!r || r.deletedAt) return { message: "ไม่พบเส้นทางนี้ในทะเบียน หรือถูกซ่อนแล้ว" };
  if (!r.destination) return { message: "เส้นทางจุดเดียวใช้ port เดียวต่อวงจร — ไม่ต้องจับคู่" };
  if (!aId) return { errors: { a: "เลือก port ต้นทาง" } };
  if (!zId) return { errors: { z: "เลือก port ปลายทาง" } };
  if (aId === zId) return { errors: { z: "เลือก port คนละตัวกับต้นทาง" } };
  const rows = await tx.bandwidthPort.findMany({ where: { id: { in: [aId, zId] } }, select: { id: true, routeId: true, pairKey: true, device: { select: { siteId: true } } } });
  const a = rows.find((x) => x.id === aId);
  const z = rows.find((x) => x.id === zId);
  if (!a || a.routeId !== routeId) return { errors: { a: "port ต้นทางนี้ไม่ใช่ port ของเส้นทางนี้แล้ว — โหลดหน้าใหม่" } };
  if (!z || z.routeId !== routeId) return { errors: { z: "port ปลายทางนี้ไม่ใช่ port ของเส้นทางนี้แล้ว — โหลดหน้าใหม่" } };
  if (a.device.siteId !== r.originSiteId) return { errors: { a: "port ต้นทางต้องอยู่ที่อุปกรณ์ของสถานที่ต้นทาง" } };
  if (z.device.siteId !== r.destinationSiteId) return { errors: { z: "port ปลายทางต้องอยู่ที่อุปกรณ์ของสถานที่ปลายทาง" } };
  const old = [a.pairKey, z.pairKey].filter((k): k is string => !!k);
  if (old.length) {
    const partners = await tx.bandwidthPort.findMany({ where: { pairKey: { in: old }, id: { notIn: [aId, zId] } }, select: { id: true } });
    for (const p of partners) await tx.bandwidthPort.update({ where: { id: p.id }, data: { pairKey: null, updatedBy: actor } });
  }
  const key = randomUUID();
  for (const id of [aId, zId]) await tx.bandwidthPort.update({ where: { id }, data: { pairKey: key, updatedBy: actor } });
  return { ok: true };
}

/** แยกคู่ — port ทั้งสองยังเป็นของเส้นทางเดิม แค่ไม่ผูกกันเป็นวงจร */
export async function unpairPortTx(tx: TX, routeId: string, portId: string, actor: string): Promise<Saved> {
  const p = await tx.bandwidthPort.findUnique({ where: { id: portId }, select: { routeId: true, pairKey: true } });
  if (!p || p.routeId !== routeId) return { message: "port นี้ไม่ใช่ port ของเส้นทางนี้แล้ว — โหลดหน้าใหม่" };
  if (!p.pairKey) return { message: "port นี้ยังไม่มีคู่" };
  const both = await tx.bandwidthPort.findMany({ where: { pairKey: p.pairKey }, select: { id: true } });
  for (const x of both) await tx.bandwidthPort.update({ where: { id: x.id }, data: { pairKey: null, updatedBy: actor } });
  return { ok: true };
}
