"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { clearPortTx, createDeviceTx, deleteDeviceTx, movePortTx, setPortTx, updateDeviceTx, type Saved } from "@/lib/bandwidth/save";
import { parseDevice, parsePort, type FieldErrors } from "@/lib/bandwidth/validate";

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
