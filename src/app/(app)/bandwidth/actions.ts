"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { clearPortTx, createDeviceTx, createRouteTx, deleteDeviceTx, deleteRouteTx, movePortTx, setPortTx, updateDeviceTx, updateRouteTx, type Saved } from "@/lib/bandwidth/save";
import { lineContext } from "@/lib/bandwidth/load-circuits";
import { parseDevice, parsePort, parseRoute, circuitValue, type FieldErrors } from "@/lib/bandwidth/validate";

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
 * เพิ่ม/แก้ไข port ของวงจรหนึ่ง ๆ (หน้า /bandwidth/circuits/[lineId]) — ผู้ใช้งานเป็นคู่สัญญาของสัญญานั้น ผูกวงจรนี้เสมอ
 * isNew = เพิ่มใหม่ (ห้ามทับ port ที่มีผู้ใช้แล้ว)
 */
export async function saveCircuitPort(lineId: string, isNew: boolean, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const line = await lineContext(lineId);
  if (!line) return { message: "ไม่พบวงจรนี้ อาจถูกแก้ไขสัญญาไปแล้ว" };
  const deviceId = String(fd.get("deviceId") ?? "");
  const portNo = Number(fd.get("portNo"));
  if (!deviceId) return { errors: { deviceId: "เลือกอุปกรณ์" } };
  if (!Number.isInteger(portNo) || portNo < 1) return { errors: { portNo: "เลือก port" } };
  fd.set("ownerType", "CUSTOMER");
  fd.set("ownerCustomerId", line.customerId);
  fd.set("contractId", line.contractId);
  fd.set("circuit", circuitValue(line.origin, line.destination));
  const parsed = parsePort(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: `${isNew ? "เพิ่ม" : "แก้ไข"} port ${portNo} ของวงจร` }, async (tx) => {
    if (isNew && (await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true } }))) return { errors: { portNo: `port ${portNo} มีผู้ใช้งานแล้ว` } };
    return setPortTx(tx, deviceId, portNo, parsed.data, actor.actor);
  }).catch(logged("saveCircuitPort"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

/**
 * เพิ่ม/แก้ไข port ของเส้นทางหนึ่ง ๆ (หน้า /bandwidth/routes/[routeId]) — เลือกสัญญาที่ใช้เส้นทางนี้ได้ (ไม่เลือก = port ของ กฟภ./อื่น ๆ)
 * คู่สัญญาอ่านจากสัญญาฝั่งเซิร์ฟเวอร์เสมอ ไม่เชื่อค่าจากฟอร์ม; isNew = เพิ่มใหม่ (ห้ามทับ port ที่มีผู้ใช้แล้ว)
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
  fd.delete("circuit");
  if (contractId) {
    const k = await db.contract.findUnique({ where: { id: contractId }, select: { customerId: true } });
    if (!k) return { errors: { contractId: "ไม่พบสัญญานี้" } };
    fd.set("ownerType", "CUSTOMER");
    fd.set("ownerCustomerId", k.customerId);
  }
  const parsed = parsePort(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const result = await auditedTransaction({ ...actor, reason: `${isNew ? "เพิ่ม" : "แก้ไข"} port ${portNo} ของเส้นทาง` }, async (tx) => {
    if (isNew && (await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } }, select: { id: true } }))) return { errors: { portNo: `port ${portNo} มีผู้ใช้งานแล้ว` } };
    return setPortTx(tx, deviceId, portNo, parsed.data, actor.actor);
  }).catch(logged("saveRoutePort"));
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
