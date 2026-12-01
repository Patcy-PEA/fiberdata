"use server";

import { refresh } from "next/cache";
import { auditedTransaction } from "@/lib/audit";
import { NO_PERMISSION_MESSAGE, requireKbt } from "@/lib/documents/guard";
import { addLibraryDocTx, defaultTitle, deleteLibraryDocTx, parseTitle, renameLibraryDocTx } from "@/lib/documents/library";
import { validateUpload } from "@/lib/documents/upload";
import { getStorage, newFileKey } from "@/lib/files/storage";

/** ผลของ action ที่ใช้กับ useActionState — ทุก action ตรวจสิทธิ์ กบท. ฝั่งเซิร์ฟเวอร์ก่อนเสมอ */
export type FormState = { ok?: boolean; errors?: { title?: string; file?: string }; message?: string; values?: { title: string } };

const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
const READ_ONLY: FormState = { message: NO_PERMISSION_MESSAGE };

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));

export async function uploadLibraryDoc(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireKbt("อัปโหลดเอกสารในหน้าเอกสาร");
  if (!actor) return READ_ONLY;
  const file = fd.get("file");
  const rawTitle = String(fd.get("title") ?? "");
  const values = { title: rawTitle };
  if (!(file instanceof File) || file.size === 0) return { errors: { file: "กรุณาเลือกไฟล์" }, values };
  const check = validateUpload({ name: file.name, type: file.type, size: file.size });
  if (!check.ok) return { errors: { file: check.message }, values };
  // ไม่กรอกชื่อ → ใช้ชื่อไฟล์ (ไม่มีนามสกุล) เป็นชื่อเริ่มต้น
  const title = parseTitle(rawTitle.trim() ? rawTitle : defaultTitle(file.name));
  if (!title.ok) return { errors: { title: title.error }, values };

  const key = newFileKey(check.ext);
  await getStorage().put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  const pending = { key, fileName: file.name, mimeType: file.type, sizeBytes: file.size };
  const done = await auditedTransaction(actor, (tx) => addLibraryDocTx(tx, pending, title.title, actor.actor)).catch(logged("uploadLibraryDoc"));
  if (!done) {
    await removeFile(key);
    return FAILED;
  }
  refresh();
  return { ok: true };
}

export async function renameLibraryDoc(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireKbt("เปลี่ยนชื่อเอกสารในหน้าเอกสาร");
  if (!actor) return READ_ONLY;
  const rawTitle = String(fd.get("title") ?? "");
  const title = parseTitle(rawTitle);
  if (!title.ok) return { errors: { title: title.error }, values: { title: rawTitle } };
  const result = await auditedTransaction(actor, (tx) => renameLibraryDocTx(tx, id, title.title)).catch(logged("renameLibraryDoc"));
  if (!result) return FAILED;
  if ("error" in result) return { message: result.error };
  refresh();
  return { ok: true };
}

export async function deleteLibraryDoc(id: string): Promise<FormState> {
  const actor = await requireKbt("ลบเอกสารในหน้าเอกสาร");
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction(actor, (tx) => deleteLibraryDocTx(tx, id)).catch(logged("deleteLibraryDoc"));
  if (!result) return FAILED;
  if ("error" in result) return { message: result.error };
  await removeFile(result.fileKey);
  refresh();
  return { ok: true };
}
