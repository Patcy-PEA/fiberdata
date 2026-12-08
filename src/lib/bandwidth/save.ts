import { randomUUID } from "node:crypto";
import type { TX } from "@/lib/db";
import { createSiteTx, findSiteIdByKey, type Saved } from "@/lib/sites/save";
import { parseSite, siteKey } from "@/lib/sites/validate";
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

/** ยกเลิกทั้ง transaction (ไม่บันทึกอะไรเลย) แต่ยังส่งผลผิดพลาดกลับไปแสดงให้ผู้ใช้ */
export class SaveRollback extends Error {
  constructor(readonly result: Saved) {
    super("rollback");
  }
}

/**
 * pairWith = id ของ port อีกปลายที่ยังไม่มีคู่ → บันทึก port นี้แล้วจับคู่เป็นวงจรเดียวกันใน transaction เดียว
 * จับคู่ไม่ผ่าน = ยกเลิกทั้งหมด (throw SaveRollback) ไม่ให้เหลือ port ที่บันทึกแล้วแต่ไม่ได้คู่ตามที่ผู้ใช้กด
 */
export async function saveRoutePortTx(tx: TX, routeId: string, isNew: boolean, deviceId: string, portNo: number, d: PortInput, actor: string, pairWith?: string): Promise<Saved> {
  const saved = await saveRoutePortOnlyTx(tx, routeId, isNew, deviceId, portNo, d, actor);
  if (!("ok" in saved)) return saved;
  if (!pairWith) return { ok: true };
  const r = await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: routeId }, select: { originSiteId: true } });
  const other = await tx.bandwidthPort.findUnique({ where: { id: pairWith }, select: { device: { select: { siteId: true } } } });
  const own = await tx.bandwidthPort.findUniqueOrThrow({ where: { deviceId_portNo: { deviceId: saved.deviceId, portNo } }, select: { id: true } });
  const [a, z] = other?.device.siteId === r.originSiteId ? [pairWith, own.id] : [own.id, pairWith];
  const paired = await pairPortsTx(tx, routeId, a, z, actor);
  if (!("ok" in paired)) throw new SaveRollback({ message: `จับคู่ไม่สำเร็จ: ${"message" in paired ? paired.message : Object.values(paired.errors)[0]} — ยังไม่ได้บันทึก port` });
  return { ok: true };
}

/**
 * กำหนดสถานะหลาย port ของอุปกรณ์เดียวพร้อมกัน (ปุ่ม "เลือกหลาย port" หน้าเส้นทาง) — d = ข้อมูลที่ตั้งให้ทุก port, "FREE" = ล้างการใช้งาน
 * ผิดพลาดที่ port ใดก็ตาม = ยกเลิกทั้งหมด (throw SaveRollback) ไม่ให้เหลือบางส่วนที่เปลี่ยนแล้ว; port ที่การจองถือไว้เปลี่ยนที่นี่ไม่ได้
 */
export async function saveRoutePortsTx(tx: TX, routeId: string, deviceId: string, portNos: number[], d: PortInput | "FREE", actor: string): Promise<Saved> {
  const fail = (message: string): never => {
    throw new SaveRollback({ message: `${message} — ยังไม่ได้เปลี่ยนสถานะ port ใดเลย` });
  };
  if (!portNos.length) return { message: "เลือก port อย่างน้อย 1 port" };
  if (deviceId.startsWith(NEW_DEVICE_PREFIX)) {
    const dev = await ensureRouteDeviceTx(tx, routeId, deviceId.slice(NEW_DEVICE_PREFIX.length), actor);
    if (!("ok" in dev)) return fail("message" in dev ? dev.message : Object.values(dev.errors)[0] ?? "ไม่สำเร็จ");
    deviceId = dev.id;
  }
  const rows = await tx.bandwidthPort.findMany({ where: { deviceId, portNo: { in: portNos } }, select: { portNo: true, status: true, routeId: true, reservationId: true, contractId: true } });
  const byNo = new Map(rows.map((r) => [r.portNo, r]));
  for (const n of portNos) {
    const hit = byNo.get(n);
    if (hit?.reservationId) fail(`port ${n} อยู่ในใบจอง — จัดการที่หน้าการจอง`);
    if (hit?.contractId) fail(`port ${n} ผูกกับสัญญาแล้ว — แก้ไขทีละ port`);
    if (hit?.status === "IN_USE" && hit.routeId !== routeId) fail(`port ${n} เป็นของเส้นทางอื่น — แก้ไขที่หน้าเส้นทางนั้น`);
    if (d === "FREE") {
      if (!hit) continue; // ว่างอยู่แล้ว
      const cleared = await clearPortTx(tx, deviceId, n);
      if (!("ok" in cleared)) fail(`port ${n}: ${"message" in cleared ? cleared.message : Object.values(cleared.errors)[0]}`);
      continue;
    }
    const saved = await saveRoutePortOnlyTx(tx, routeId, !hit, deviceId, n, d, actor);
    if (!("ok" in saved)) fail(`port ${n}: ${"message" in saved ? saved.message : Object.values(saved.errors)[0]}`);
  }
  return { ok: true };
}

/** บันทึก port ของเส้นทาง — คืน id อุปกรณ์จริง (อุปกรณ์เริ่มต้น new:… ถูกสร้างตอนนี้) */
async function saveRoutePortOnlyTx(tx: TX, routeId: string, isNew: boolean, deviceId: string, portNo: number, d: PortInput, actor: string): Promise<Saved<{ deviceId: string }>> {
  if (deviceId.startsWith(NEW_DEVICE_PREFIX)) {
    const dev = await ensureRouteDeviceTx(tx, routeId, deviceId.slice(NEW_DEVICE_PREFIX.length), actor);
    if (!("ok" in dev)) return dev;
    deviceId = dev.id;
  }
  const hit = await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { routeId: true, status: true } });
  // port ที่ชำรุด/จองตั้งสถานะทับได้จากทุกเส้นทาง (เช่น ปลดชำรุดแล้วใช้งาน); port ที่มีผู้ใช้แล้ว (IN_USE) แก้ได้เฉพาะของเส้นทางนี้
  if (isNew && hit?.status === "IN_USE") return { errors: { portNo: `port ${portNo} มีผู้ใช้งานแล้ว` } };
  if (!isNew && (!hit || (hit.status === "IN_USE" && hit.routeId !== routeId))) return { errors: { portNo: `port ${portNo} ไม่ใช่ port ของเส้นทางนี้ — แก้ไขไม่ได้` } };
  const set = await setPortTx(tx, deviceId, portNo, d, actor);
  return "ok" in set ? { ok: true, deviceId } : set;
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

/** ผูกสถานที่ให้ปลายเส้นทางที่ยังไม่ผูก (ปลายที่ผูกแล้วเปลี่ยนผ่าน "แก้ไขเส้นทาง" เท่านั้น) — ผูกแล้วจึงมีอุปกรณ์ให้เลือก port ที่ปลายนั้น */
export async function linkRouteEndTx(tx: TX, routeId: string, side: "originSiteId" | "destinationSiteId", siteId: string): Promise<Saved> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true, destinationSiteId: true, destination: true, deletedAt: true } });
  if (!r || r.deletedAt) return { message: "ไม่พบเส้นทางนี้ในทะเบียน หรือถูกซ่อนแล้ว" };
  if (side === "destinationSiteId" && !r.destination) return { message: "เส้นทางจุดเดียวไม่มีปลายทาง" };
  if (r[side]) return { message: "ปลายนี้ผูกสถานที่แล้ว — เปลี่ยนได้ที่ “แก้ไขเส้นทาง”" };
  if (!siteId) return { errors: { siteId: "เลือกสถานที่" } };
  if (siteId === r[side === "originSiteId" ? "destinationSiteId" : "originSiteId"]) return { errors: { siteId: "ต้นทางและปลายทางเป็นสถานที่เดียวกันไม่ได้" } };
  const bad = await siteError(tx, siteId);
  if (bad) return { errors: bad };
  await tx.bandwidthRoute.update({ where: { id: routeId }, data: { [side]: siteId } });
  return { ok: true };
}

/**
 * ปลายที่ชื่อยังไม่มีในทะเบียนสถานที่: เพิ่มสถานที่ใหม่ชื่อนั้น (เขต/จังหวัด/อำเภอ ตามเส้นทาง) แล้วผูกให้ปลายนั้น — transaction เดียว
 * ชื่อซ้ำกับสถานที่ที่มีอยู่ (ไม่สนเว้นวรรค/คำย่อ/ชื่ออื่น) = ใช้สถานที่เดิม ไม่สร้างซ้ำ
 */
export async function linkRouteEndNewSiteTx(tx: TX, routeId: string, side: "originSiteId" | "destinationSiteId", name: string): Promise<Saved<{ siteId: string }>> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { regionId: true, province: true, district: true } });
  if (!r) return { message: "ไม่พบเส้นทางนี้ในทะเบียน หรือถูกซ่อนแล้ว" };
  let siteId = await findSiteIdByKey(tx, siteKey(name));
  if (!siteId) {
    const parsed = parseSite(new Map([["name", name], ["regionId", r.regionId ?? ""], ["province", r.province ?? ""], ["district", r.district ?? ""]]));
    if (!parsed.ok) return { errors: { siteId: Object.values(parsed.errors)[0] ?? "เพิ่มสถานที่ไม่ได้" } };
    const made = await createSiteTx(tx, parsed.data);
    if (!("ok" in made)) return "errors" in made ? { errors: { siteId: Object.values(made.errors)[0] ?? "เพิ่มสถานที่ไม่ได้" } } : made;
    siteId = made.id;
  }
  const linked = await linkRouteEndTx(tx, routeId, side, siteId);
  if (!("ok" in linked)) throw new SaveRollback(linked); // ไม่ทิ้งสถานที่ที่สร้างแล้วแต่ไม่ได้ผูก
  return { ok: true, siteId };
}

/**
 * เพิ่ม port อีกปลายให้ port ที่ยังไม่มีคู่ แล้วจับคู่เป็นวงจรเดียวกัน — ทุกอย่างใน transaction เดียว:
 * ผู้ใช้งาน/สัญญา/service type คัดลอกจาก port คู่ (วงจรเดียวกัน = ผู้ใช้เดียวกัน);
 * อีกปลายยังไม่ผูกสถานที่ + เลือกอุปกรณ์เริ่มต้น new:<siteId> = ผูกสถานที่นั้นให้เส้นทางก่อน แล้วสร้างอุปกรณ์;
 * ผิดพลาดขั้นใดก็ตาม throw SaveRollback (ไม่ให้เหลือเส้นทางที่ผูกสถานที่แล้วแต่ port ไม่ได้บันทึก)
 */
export async function addPairPortTx(tx: TX, routeId: string, pairWith: string, deviceId: string, portNo: number, actor: string): Promise<Saved> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true, destinationSiteId: true, destination: true, deletedAt: true } });
  if (!r || r.deletedAt) return { message: "ไม่พบเส้นทางนี้ในทะเบียน หรือถูกซ่อนแล้ว" };
  if (!r.destination) return { message: "เส้นทางจุดเดียวใช้ port เดียวต่อวงจร — ไม่ต้องจับคู่" };
  const p = await tx.bandwidthPort.findUnique({
    where: { id: pairWith },
    select: { routeId: true, status: true, reservationId: true, ownerType: true, ownerCustomerId: true, ownerName: true, ownerUnit: true, contractId: true, serviceType: true, serviceTypeOther: true, device: { select: { siteId: true } } },
  });
  if (!p || p.routeId !== routeId) return { message: "port คู่ไม่ใช่ port ของเส้นทางนี้แล้ว — โหลดหน้าใหม่" };
  if (p.status !== "IN_USE") return { message: "จับคู่ได้เฉพาะ port ที่ใช้งานอยู่" };
  const side = p.device.siteId === r.originSiteId ? "destinationSiteId" : p.device.siteId === r.destinationSiteId ? "originSiteId" : null;
  if (!side) return { message: "port คู่ไม่ได้อยู่ที่สถานที่ปลายของเส้นทางนี้" };
  if (deviceId.startsWith(NEW_DEVICE_PREFIX) && !r[side]) {
    const siteId = deviceId.slice(NEW_DEVICE_PREFIX.length);
    if (siteId === p.device.siteId) return { errors: { siteId: "เลือกสถานที่คนละแห่งกับปลายของ port คู่" } };
    const bad = await siteError(tx, siteId);
    if (bad) return { errors: bad };
    await tx.bandwidthRoute.update({ where: { id: routeId }, data: { [side]: siteId } });
  }
  const input: PortInput = { status: "IN_USE", ownerType: p.ownerType, ownerCustomerId: p.ownerCustomerId, ownerName: p.ownerName, ownerUnit: p.ownerUnit, contractId: p.contractId, routeId, serviceType: p.serviceType, serviceTypeOther: p.serviceTypeOther, note: null };
  const saved = await saveRoutePortTx(tx, routeId, true, deviceId, portNo, input, actor, pairWith);
  if (!("ok" in saved)) throw new SaveRollback(saved);
  // port คู่มาจากบันทึกการใช้งาน/การจอง → port ใหม่อยู่ในใบเดียวกัน (ผูกสัญญาทีหลังได้ทั้งคู่)
  if (p.reservationId) {
    const { pairKey } = await tx.bandwidthPort.findUniqueOrThrow({ where: { id: pairWith }, select: { pairKey: true } });
    const own = await tx.bandwidthPort.findFirstOrThrow({ where: { pairKey, id: { not: pairWith } }, select: { id: true } });
    await tx.bandwidthPort.update({ where: { id: own.id }, data: { reservationId: p.reservationId, updatedBy: actor } });
    await syncReservationsTx(tx, [p.reservationId]);
  }
  return saved;
}

/** เปลี่ยนคู่ของ port เป็น port อีกปลายตัวอื่น (ลำดับต้นทาง/ปลายทางดูจากสถานที่ของ port) — คู่เดิมถูกแยกออกตาม pairPortsTx */
export async function repairPortsTx(tx: TX, routeId: string, portId: string, otherId: string, actor: string): Promise<Saved> {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true } });
  const p = await tx.bandwidthPort.findUnique({ where: { id: portId }, select: { device: { select: { siteId: true } } } });
  if (!r || !p) return { message: "ไม่พบ port หรือเส้นทางนี้แล้ว — โหลดหน้าใหม่" };
  return p.device.siteId === r.originSiteId ? pairPortsTx(tx, routeId, portId, otherId, actor) : pairPortsTx(tx, routeId, otherId, portId, actor);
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
