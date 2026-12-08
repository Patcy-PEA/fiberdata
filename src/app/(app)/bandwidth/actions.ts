"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { clearPortTx, createDeviceTx, createRouteTx, deleteDeviceTx, deleteRouteTx, movePortTx, repairPortsTx, addPairPortTx, linkRouteEndNewSiteTx, linkRouteEndTx, saveRoutePortTx, saveRoutePortsTx, SaveRollback, setPortTx, unpairPortTx, updateDeviceTx, updateRouteTx, type Saved } from "@/lib/bandwidth/save";
import { NEW_DEVICE_PREFIX } from "@/lib/bandwidth/standard";
import { parseDevice, parsePort, parseRoute, type FieldErrors } from "@/lib/bandwidth/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string };

const READ_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การเพิ่ม/แก้ไขอุปกรณ์และ port ทำได้เฉพาะ กบท. และ กบข./กดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

/** สิทธิ์หน้า Bandwidth (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว */
async function editor() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

function stateOf(result: Saved | undefined): FormState {
  if (!result) return FAILED;
  if ("errors" in result) return { errors: result.errors };
  if ("message" in result) return { message: result.message };
  return { ok: true };
}

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

export async function createDevice(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseDevice(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: "เพิ่มอุปกรณ์ Bandwidth" }, (tx) => createDeviceTx(tx, parsed.data, actor.actor)).catch(logged("createDevice"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect(`/bandwidth/devices/${result.id}`);
}

export async function updateDevice(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseDevice(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: "แก้ไขอุปกรณ์ Bandwidth" }, (tx) => updateDeviceTx(tx, id, parsed.data)).catch(logged("updateDevice"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function deleteDevice(id: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบอุปกรณ์ Bandwidth" }, (tx) => deleteDeviceTx(tx, id)).catch(logged("deleteDevice"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect(`/bandwidth/${result.siteId}`);
}

export async function setPort(deviceId: string, portNo: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parsePort(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: `กำหนดผู้ใช้งาน port ${portNo}` }, (tx) => setPortTx(tx, deviceId, portNo, parsed.data, actor.actor)).catch(logged("setPort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function clearPort(deviceId: string, portNo: number): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: `ล้างการใช้งาน port ${portNo}` }, (tx) => clearPortTx(tx, deviceId, portNo)).catch(logged("clearPort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function movePort(deviceId: string, from: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const to = Number(fd.get("to"));
  const result = await auditedTransaction({ ...actor, reason: `ย้ายการใช้งาน port ${from} → ${to}` }, (tx) => movePortTx(tx, deviceId, from, to)).catch(logged("movePort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

/**
 * เพิ่ม/แก้ไข port ของเส้นทางหนึ่ง ๆ (หน้า /bandwidth/routes/[routeId]) — เลือกสัญญาที่ใช้เส้นทางนี้ได้ (ไม่เลือก = port ของ กฟภ./อื่น ๆ)
 * บริษัทอ่านจากสัญญาฝั่งเซิร์ฟเวอร์เสมอ ไม่เชื่อค่าจากฟอร์ม; isNew = เพิ่มใหม่ (ห้ามทับ port ที่มีผู้ใช้แล้ว)
 */
export async function saveRoutePort(routeId: string, isNew: boolean, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const deviceId = String(fd.get("deviceId") ?? "");
  const portNo = Number(fd.get("portNo"));
  if (!deviceId) return { errors: { deviceId: "เลือกอุปกรณ์" } };
  if (!Number.isInteger(portNo) || portNo < 1) return { errors: { portNo: "เลือก port" } };
  const contractId = String(fd.get("contractId") ?? "").trim();
  fd.set("routeId", routeId);
  fd.delete("ownerCustomerId");
  // ชำรุด/จอง ไม่มีผู้ใช้/สัญญา (parsePort ล้างให้เอง); ผู้ใช้งานจากสัญญา = บริษัทของสัญญานั้น
  const inUse = (String(fd.get("status") ?? "") || "IN_USE") === "IN_USE";
  if (contractId && inUse) {
    const k = await db.contract.findUnique({ where: { id: contractId }, select: { customerId: true } });
    if (!k) return { errors: { contractId: "ไม่พบสัญญานี้" } };
    fd.set("ownerType", "CUSTOMER");
    fd.set("ownerCustomerId", k.customerId);
  }
  const parsed = parsePort(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: `${isNew ? "เพิ่ม" : "แก้ไข"} port ${portNo} ของเส้นทาง` }, (tx) => saveRoutePortTx(tx, routeId, isNew, deviceId, portNo, parsed.data, actor.actor)).catch(logged("saveRoutePort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

/**
 * กำหนดสถานะหลาย port ของอุปกรณ์เดียวพร้อมกัน (ปุ่ม "เลือกหลาย port" หน้าเส้นทาง) — fd: status = FREE (ล้าง) | IN_USE (+ ownerType=PEA …) | FAULTY (+ note)
 * "จอง"/"บริษัทใช้งาน" ไม่ผ่านที่นี่ — ใช้ใบจอง (createPortReservation/createObservedPortUsage ที่รับหลาย port อยู่แล้ว); ผิดที่ port ใด = ไม่เปลี่ยนเลย
 */
export async function saveRoutePorts(routeId: string, deviceId: string, portNos: number[], _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const numbers = [...new Set(portNos)].sort((a, b) => a - b);
  if (!deviceId) return { errors: { deviceId: "เลือกอุปกรณ์" } };
  if (!numbers.length || numbers.some((n) => !Number.isInteger(n) || n < 1)) return { message: "เลือก port อย่างน้อย 1 port" };
  const free = String(fd.get("status") ?? "") === "FREE";
  let data: Parameters<typeof saveRoutePortsTx>[4] = "FREE";
  if (!free) {
    fd.set("routeId", routeId);
    fd.delete("ownerCustomerId");
    fd.delete("contractId"); // หลาย port ไม่ผูกสัญญา — ผูกสัญญาผ่าน "ระบุ port" ของสัญญา
    const status = String(fd.get("status") ?? "");
    if (status !== "IN_USE" && status !== "FAULTY") return { errors: { status: "เลือกสถานะที่จะกำหนด" } };
    if (status === "FAULTY") fd.set("routeId", ""); // ชำรุดไม่ผูกเส้นทาง (parsePort ล้างให้อยู่แล้ว)
    const parsed = parsePort(fd);
    if (!parsed.ok) return { errors: parsed.errors };
    data = parsed.data;
  }
  const list = numbers.join(", ");
  const result = await auditedTransaction({ ...actor, reason: `${free ? "ล้างการใช้งาน" : "กำหนดสถานะ"} port ${list} ของเส้นทาง` }, (tx) => saveRoutePortsTx(tx, routeId, deviceId, numbers, data, actor.actor)).catch((e) =>
    e instanceof SaveRollback ? e.result : logged("saveRoutePorts")(e),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function createRoute(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseRoute(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: "เพิ่มเส้นทาง Bandwidth" }, (tx) => createRouteTx(tx, parsed.data, actor.actor)).catch(logged("createRoute"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect(`/bandwidth/routes/${result.id}`);
}

export async function updateRoute(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseRoute(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: "แก้ไขเส้นทาง Bandwidth" }, (tx) => updateRouteTx(tx, id, parsed.data)).catch(logged("updateRoute"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function deleteRoute(id: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบเส้นทาง Bandwidth" }, (tx) => deleteRouteTx(tx, id)).catch(logged("deleteRoute"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect("/bandwidth");
}

/** เลือก port อีกปลายให้ port ที่ยังไม่มีคู่ (fd: deviceId — อุปกรณ์จริงหรือ new:<siteId>, portNo) → บันทึก + จับคู่ใน transaction เดียว */
export async function savePairPort(routeId: string, pairWith: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const deviceId = String(fd.get("deviceId") ?? "");
  const portNo = Number(fd.get("portNo"));
  if (!deviceId || deviceId === NEW_DEVICE_PREFIX) return { errors: { siteId: "เลือกสถานที่" } };
  if (!Number.isInteger(portNo) || portNo < 1) return { errors: { portNo: "เลือก port" } };
  const result = await auditedTransaction({ ...actor, reason: `เพิ่ม port ${portNo} คู่กับ port อีกปลายของวงจร` }, (tx) => addPairPortTx(tx, routeId, pairWith, deviceId, portNo, actor.actor)).catch((e) => (e instanceof SaveRollback ? e.result : logged("savePairPort")(e)));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

/** ผูกสถานที่ให้ปลายเส้นทางที่ยังไม่ผูก (จากตาราง port: เลือก "ปลายทาง: … (ยังไม่ผูกสถานที่)") */
export async function linkRouteEnd(routeId: string, role: "ต้นทาง" | "ปลายทาง", siteId: string): Promise<FormState & { siteId?: string }> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const side = role === "ต้นทาง" ? "originSiteId" : "destinationSiteId";
  const result = await auditedTransaction({ ...actor, reason: `ผูกสถานที่${role}ของเส้นทาง Bandwidth` }, (tx) => linkRouteEndTx(tx, routeId, side, siteId)).catch(logged("linkRouteEnd"));
  if (result && "ok" in result) refresh();
  return { ...stateOf(result), siteId };
}

/** ปลายที่ยังไม่มีในทะเบียนสถานที่: เพิ่มสถานที่ใหม่ชื่อ name แล้วผูกให้ปลายนั้น */
export async function linkRouteEndNewSite(routeId: string, role: "ต้นทาง" | "ปลายทาง", name: string): Promise<FormState & { siteId?: string }> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const side = role === "ต้นทาง" ? "originSiteId" : "destinationSiteId";
  const result = await auditedTransaction({ ...actor, reason: `เพิ่มสถานที่ “${name}” และผูกเป็น${role}ของเส้นทาง Bandwidth` }, (tx) => linkRouteEndNewSiteTx(tx, routeId, side, name)).catch((e) => (e instanceof SaveRollback ? e.result : logged("linkRouteEndNewSite")(e)));
  if (result && "ok" in result) refresh();
  return { ...stateOf(result), siteId: result && "siteId" in result ? result.siteId : undefined };
}

/** แก้ไขคู่ port: newPartnerId = port อีกปลายที่จะคู่ด้วย, ว่าง = แยกคู่ — ต้องมีเหตุผล (บันทึกใน audit log พร้อมผู้แก้/เวลา/ค่าเดิม→ใหม่) */
export async function changePairPort(routeId: string, portId: string, newPartnerId: string, reason: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const why = reason.trim();
  if (!why) return { errors: { reason: "ระบุเหตุผลที่แก้ไขคู่" } };
  const result = await auditedTransaction({ ...actor, reason: `${newPartnerId ? "เปลี่ยนคู่ port ของวงจร" : "แยกคู่ port ของวงจร"}: ${why}` }, (tx) => (newPartnerId ? repairPortsTx(tx, routeId, portId, newPartnerId, actor.actor) : unpairPortTx(tx, routeId, portId, actor.actor))).catch(logged("changePairPort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}
