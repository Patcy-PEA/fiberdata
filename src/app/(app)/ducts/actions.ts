"use server";

import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createRouteTx, deleteRouteTx, updateRouteTx, type Saved } from "@/lib/ducts/save";
import { parseRoute, type FieldErrors } from "@/lib/ducts/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const EDIT_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การเพิ่ม/แก้ไข/ลบจุดท่อร้อยสายทำได้เฉพาะ กบท. และ กบข./กดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

/** กบท. + กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว */
async function actor() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

const valuesOf = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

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

export async function createRoute(_prev: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const parsed = parseRoute(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction(who, (tx) => createRouteTx(tx, parsed.data)).catch(logged("createRoute"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/ducts/${result.id}`);
}

export async function updateRoute(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const parsed = parseRoute(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction(who, (tx) => updateRouteTx(tx, id, parsed.data)).catch(logged("updateRoute"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/ducts/${id}`);
}

/** ลบจุดที่ยังไม่ถูกใช้ (กรณีกรอกผิด); มีประวัติอ้างถึง → ซ่อน */
export async function deleteRoute(id: string): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const result = await auditedTransaction({ ...who, reason: "ลบจุดท่อร้อยสาย" }, (tx) => deleteRouteTx(tx, id)).catch(logged("deleteRoute"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect("/ducts");
}
