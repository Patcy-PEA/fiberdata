"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import type { PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";
import { attachRouteFileTx, createRouteTx, deleteRouteFileTx, deleteRouteTx, updateRouteFileTx, updateRouteTx, type Saved } from "@/lib/ducts/save";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { parseDocTitle } from "@/lib/fiber/validate";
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

/** ตรวจ + เก็บไฟล์จากฟอร์ม (PDF/JPG/PNG ไม่เกิน 25 MB) — ชื่อไฟล์ของผู้ใช้ไม่ถูกใช้สร้าง key */
async function storeFile(fd: FormData): Promise<{ upload: PendingUpload } | { error: string }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาเลือกไฟล์" };
  const check = validateUpload({ name: file.name, type: file.type, size: file.size });
  if (!check.ok) return { error: check.message };
  const key = newFileKey(check.ext);
  await getStorage().put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  return { upload: { key, fileName: file.name, mimeType: file.type, sizeBytes: file.size } };
}

/** ลบไฟล์จริงหลัง transaction commit — ไม่สำเร็จไม่ทำให้ action ล้ม (ไฟล์ค้างเก็บกวาดได้ด้วย files:cleanup) */
const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));

/** แนบไฟล์เอกสาร/รูปที่เกี่ยวข้องกับจุดท่อ */
export async function attachRouteFile(routeId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const stored = await storeFile(fd);
  if ("error" in stored) return { errors: { file: stored.error }, values: valuesOf(fd) };

  const result = await auditedTransaction({ ...who, reason: "แนบไฟล์จุดท่อร้อยสาย" }, (tx) => attachRouteFileTx(tx, routeId, stored.upload, parsed.data.title, who.actor)).catch(logged("attachRouteFile"));
  if (!result || !("ok" in result)) {
    await removeFile(stored.upload.key);
    return stateOf(result, fd);
  }
  refresh();
  return { ok: true };
}

/** แก้คำอธิบายของไฟล์แนบ (ไฟล์เดิมไม่เปลี่ยน) */
export async function updateRouteFile(routeId: string, documentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...who, reason: "แก้คำอธิบายไฟล์แนบของจุดท่อร้อยสาย" }, (tx) => updateRouteFileTx(tx, routeId, documentId, parsed.data.title)).catch(logged("updateRouteFile"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  refresh();
  return { ok: true };
}

export async function deleteRouteFile(routeId: string, documentId: string): Promise<FormState> {
  const who = await actor();
  if (!who) return EDIT_ONLY;
  const result = await auditedTransaction({ ...who, reason: "ลบไฟล์แนบของจุดท่อร้อยสาย" }, (tx) => deleteRouteFileTx(tx, routeId, documentId)).catch(logged("deleteRouteFile"));
  if (!result || !("ok" in result)) return stateOf(result);
  await removeFile(result.fileKey);
  refresh();
  return { ok: true };
}
