"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { parseDocTitle } from "@/lib/fiber/validate";
import { validateUpload } from "@/lib/documents/upload";
import type { PendingUpload } from "@/lib/documents/save";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { attachQuotationFilesTx, deleteQuotationFileTx, updateQuotationFileTx } from "@/lib/quotations/files";
import type { FieldErrors } from "@/lib/contracts/validate";
import { createQuotationTx, deleteQuotationTx, updateQuotationTx } from "@/lib/quotations/save";
import { parseQuotation, type QuotationDraft } from "@/lib/quotations/validate";

export type QuotationFormState = { errors?: FieldErrors; message?: string };

const NO_PERMISSION: QuotationFormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การสร้าง/แก้ไขใบเสนอทำได้เฉพาะ กบท." };
const FAILED: QuotationFormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

async function kbtActor(reason: string) {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return { actor: user.id, role: user.role, unit: user.unit, reason };
}

function draftOf(fd: FormData): QuotationDraft | null {
  try {
    const d = JSON.parse(String(fd.get("payload") ?? "")) as QuotationDraft;
    return d && Array.isArray(d.phases) ? d : null;
  } catch {
    return null;
  }
}

/** id ว่าง = สร้างใหม่ */
export async function saveQuotation(id: string | null, _prev: QuotationFormState, fd: FormData): Promise<QuotationFormState> {
  const actor = await kbtActor(id ? "แก้ไขใบเสนอค่าบริการ" : "สร้างใบเสนอค่าบริการ");
  if (!actor) return NO_PERMISSION;
  const d = draftOf(fd);
  if (!d) return FAILED;
  const r = parseQuotation(d);
  if (!r.ok) return { errors: r.errors };
  const out = await auditedTransaction(actor, (tx) => (id ? updateQuotationTx(tx, id, r.data) : createQuotationTx(tx, r.data))).catch((e: unknown) => {
    console.error("saveQuotation failed", id, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors, message: out.errors.form };
  redirect(`/quotations/${out.id}`);
}

export async function deleteQuotation(id: string): Promise<{ message?: string }> {
  const actor = await kbtActor("ลบใบเสนอค่าบริการ");
  if (!actor) return NO_PERMISSION;
  const ok = await auditedTransaction(actor, (tx) => deleteQuotationTx(tx, id)).then(
    () => true,
    (e: unknown) => {
      console.error("deleteQuotation failed", id, e);
      return false;
    },
  );
  if (!ok) return { message: "ลบไม่สำเร็จ — ลองใหม่อีกครั้ง" };
  redirect("/quotations");
}

// ───────── ไฟล์เอกสารแนบ (หลายไฟล์) ─────────

export type FileFormState = { ok?: boolean; errors?: Partial<Record<string, string>>; message?: string };

const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));

export async function attachQuotationFiles(quotationId: string, _prev: FileFormState, fd: FormData): Promise<FileFormState> {
  const actor = await kbtActor("แนบไฟล์ใบเสนอค่าบริการ");
  if (!actor) return NO_PERMISSION;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { errors: { file: "กรุณาเลือกไฟล์" } };
  // ตรวจครบทุกไฟล์ก่อนเก็บ — ไม่ผ่านสักไฟล์ = ไม่แนบเลย
  const checks = files.map((f) => ({ f, c: validateUpload({ name: f.name, type: f.type, size: f.size }) }));
  const bad = checks.find((x) => !x.c.ok);
  if (bad && !bad.c.ok) return { errors: { file: `${bad.f.name}: ${bad.c.message}` } };
  const stored: PendingUpload[] = [];
  try {
    for (const { f, c } of checks) {
      if (!c.ok) continue;
      const key = newFileKey(c.ext);
      await getStorage().put(key, new Uint8Array(await f.arrayBuffer()), f.type);
      stored.push({ key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
    }
    const title = files.length === 1 ? parsed.data.title : null;
    const r = await auditedTransaction(actor, (tx) => attachQuotationFilesTx(tx, quotationId, stored, title, actor.actor));
    if (!("ok" in r)) throw new Error(r.message);
  } catch (e) {
    console.error("attachQuotationFiles failed", quotationId, e);
    await Promise.all(stored.map((s) => removeFile(s.key)));
    return FAILED;
  }
  refresh();
  return { ok: true };
}

export async function updateQuotationFile(quotationId: string, documentId: string, _prev: FileFormState, fd: FormData): Promise<FileFormState> {
  const actor = await kbtActor("แก้คำอธิบายไฟล์แนบของใบเสนอ");
  if (!actor) return NO_PERMISSION;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const r = await auditedTransaction(actor, (tx) => updateQuotationFileTx(tx, quotationId, documentId, parsed.data.title)).catch(() => null);
  if (!r) return FAILED;
  if (!("ok" in r)) return { message: r.message };
  refresh();
  return { ok: true };
}

export async function deleteQuotationFile(quotationId: string, documentId: string): Promise<FileFormState> {
  const actor = await kbtActor("ลบไฟล์แนบของใบเสนอ");
  if (!actor) return NO_PERMISSION;
  const r = await auditedTransaction(actor, (tx) => deleteQuotationFileTx(tx, quotationId, documentId)).catch(() => null);
  if (!r) return FAILED;
  if (!("ok" in r)) return { message: r.message };
  await removeFile(r.fileKey);
  refresh();
  return { ok: true };
}
