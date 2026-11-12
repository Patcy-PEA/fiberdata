"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { addLossTx, assignLineCoresTx, createSegmentTx, deleteLossTx, deleteSegmentTx, setCoreStatusTx, updateSegmentTx, type Saved } from "@/lib/fiber/save";
import { parseCoreNumbers, parseCoreStatus, parseLoss, parseSegment, type FieldErrors } from "@/lib/fiber/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const KBT_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การเพิ่ม/แก้ไขช่วงสายและกำหนดสถานะ core ทำได้เฉพาะ กบท." };
const TECH_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การระบุเลข core และบันทึกผล OTDR ทำได้เฉพาะ กบข./กดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

/**
 * REQUIREMENTS §2
 * - กบท.: เพิ่ม/แก้ไข/ลบเส้นทาง Fiber, กำหนดสถานะ core รายแกน
 * - กบข./กดส.: ระบุหมายเลข core ที่ใช้งานจริงต่อสัญญา, บันทึกผลทดสอบ OTDR
 */
async function actorOf(role: "KBT" | "TECH") {
  const user = await getCurrentUser();
  if (user.role !== role) return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

const valuesOf = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** แปลงผลจาก tx เป็น FormState (คงค่าที่กรอกไว้เมื่อไม่ผ่าน) */
function stateOf(result: Saved | undefined, fd?: FormData): FormState {
  if (!result) return FAILED;
  if ("errors" in result) return { errors: result.errors, values: fd && valuesOf(fd) };
  if ("message" in result) return { message: result.message, values: fd && valuesOf(fd) };
  return { ok: true };
}

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

export async function createSegment(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseSegment(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => createSegmentTx(tx, parsed.data)).catch(logged("createSegment"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/fiber/${result.id}`);
}

export async function updateSegment(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseSegment(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => updateSegmentTx(tx, id, parsed.data)).catch(logged("updateSegment"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/fiber/${id}`);
}

/** ลบช่วงสายที่ยังไม่ถูกใช้ (กรณีกรอกผิด) */
export async function deleteSegment(id: string): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบช่วงสายที่ยังไม่ถูกใช้" }, (tx) => deleteSegmentTx(tx, id)).catch(logged("deleteSegment"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect("/fiber");
}

export async function setCoreStatus(segmentId: string, coreNumber: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseCoreStatus(fd);
  if (!parsed.ok) return { errors: parsed.errors };

  const result = await auditedTransaction(actor, (tx) => setCoreStatusTx(tx, segmentId, coreNumber, parsed.data.status)).catch(logged("setCoreStatus"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function assignLineCores(segmentId: string, lineItemId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("TECH");
  if (!actor) return TECH_ONLY;
  const raw = fd.get("cores");
  const numbers = parseCoreNumbers(typeof raw === "string" ? raw : "");
  if (!numbers) return { errors: { cores: "รูปแบบเลข core ไม่ถูกต้อง (เช่น 4, 11 หรือ 16-19)" }, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => assignLineCoresTx(tx, segmentId, lineItemId, numbers)).catch(logged("assignLineCores"));
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

export async function addLoss(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("TECH");
  if (!actor) return TECH_ONLY;
  const parsed = parseLoss(fd, todayBangkok());
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => addLossTx(tx, segmentId, parsed.data)).catch(logged("addLoss"));
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

export async function deleteLoss(segmentId: string, lossId: string): Promise<FormState> {
  const actor = await actorOf("TECH");
  if (!actor) return TECH_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบผลทดสอบที่บันทึกผิด" }, (tx) => deleteLossTx(tx, segmentId, lossId)).catch(logged("deleteLoss"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}
