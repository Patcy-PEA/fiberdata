"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { parseDocTitle } from "@/lib/fiber/validate";
import { validateUpload } from "@/lib/documents/upload";
import { isQuotationMade } from "@/lib/quotations/load";
import type { PendingUpload } from "@/lib/documents/save";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { attachQuotationFilesTx, deleteQuotationFileTx, updateQuotationFileTx } from "@/lib/quotations/files";
import type { FieldErrors } from "@/lib/contracts/validate";
import { loadBaseContract, type BaseContractInfo } from "@/lib/quotations/base-contract";
import { markQuotedTx } from "@/lib/connections/save";
import { createQuotationTx, deleteQuotationTx, setBillingMonthsTx, updateQuotationTx } from "@/lib/quotations/save";
import { parseQuotation, type QuotationDraft } from "@/lib/quotations/validate";

export type QuotationFormState = { errors?: FieldErrors; message?: string };

const NO_PERMISSION: QuotationFormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การสร้าง/แก้ไขใบเสนอทำได้เฉพาะ กบท." };
const MADE_LOCKED = "ใบเสนอนี้จัดทำเป็นสัญญาแล้ว แก้ไขไม่ได้";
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

const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));

/** ตรวจไฟล์ครบทุกไฟล์ก่อนเก็บ (ไม่ผ่านสักไฟล์ = ไม่แนบเลย) แล้วเก็บลง storage — ผู้เรียกต้องลบไฟล์เองถ้า transaction ล้ม */
async function prepareFiles(fd: FormData): Promise<{ uploads: PendingUpload[] } | { error: string }> {
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const checks = files.map((f) => ({ f, c: validateUpload({ name: f.name, type: f.type, size: f.size }) }));
  const bad = checks.find((x) => !x.c.ok);
  if (bad && !bad.c.ok) return { error: `${bad.f.name}: ${bad.c.message}` };
  const uploads: PendingUpload[] = [];
  try {
    for (const { f, c } of checks) {
      if (!c.ok) continue;
      const key = newFileKey(c.ext);
      await getStorage().put(key, new Uint8Array(await f.arrayBuffer()), f.type);
      uploads.push({ key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
    }
  } catch (e) {
    console.error("prepareFiles failed", e);
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return { error: "อัปโหลดไฟล์ไม่สำเร็จ — ลองใหม่อีกครั้ง" };
  }
  return { uploads };
}

/** id ว่าง = สร้างใหม่ (แนบไฟล์ได้ตั้งแต่ตอนสร้าง — บันทึกใน transaction เดียวกัน) */
export async function saveQuotation(id: string | null, _prev: QuotationFormState, fd: FormData): Promise<QuotationFormState> {
  const actor = await kbtActor(id ? "แก้ไขใบเสนอค่าบริการ" : "สร้างใบเสนอค่าบริการ");
  if (!actor) return NO_PERMISSION;
  if (id && (await isQuotationMade(id))) return { message: MADE_LOCKED };
  const d = draftOf(fd);
  if (!d) return FAILED;
  const r = parseQuotation(d);
  if (!r.ok) return { errors: r.errors };
  const prepared = await prepareFiles(fd);
  if ("error" in prepared) return { errors: { file: prepared.error } };
  const { uploads } = prepared;
  const fromConnection = String(fd.get("fromConnection") ?? "").trim(); // สร้างจากใบยืนยันการเชื่อมต่อ → ผูกใบและเปลี่ยนสถานะเป็น "จัดทำใบเสนอแล้ว"
  const out = await auditedTransaction(actor, async (tx) => {
    const saved = await (id ? updateQuotationTx(tx, id, r.data) : createQuotationTx(tx, r.data));
    if ("id" in saved && uploads.length) await attachQuotationFilesTx(tx, saved.id, uploads, null, actor.actor);
    if ("id" in saved && !id && fromConnection) await markQuotedTx(tx, fromConnection, saved.id);
    return saved;
  }).catch((e: unknown) => {
    console.error("saveQuotation failed", id, e);
    return null;
  });
  if (!out || "errors" in out) {
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return out ? { errors: out.errors, message: out.errors.form } : FAILED;
  }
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

/** ตารางคำนวณค่าบริการ: บันทึกเดือนเริ่มเรียกเก็บ (YYYY-MM) + ช่วงวันที่ค่าบริการเดิมที่ชำระไว้ (YYYY-MM-DD) — null = ล้าง */
export async function saveBillingMonths(id: string, v: { billingStart: string | null; paidFrom: string | null; paidTo: string | null; paidMonthly?: string | null }): Promise<{ message?: string }> {
  const actor = await kbtActor("บันทึกเดือนเริ่มเรียกเก็บของตารางคำนวณค่าบริการ");
  if (!actor) return NO_PERMISSION;
  const out = await auditedTransaction(actor, (tx) => setBillingMonthsTx(tx, id, v)).catch((e: unknown) => {
    console.error("saveBillingMonths failed", id, e);
    return FAILED;
  });
  if ("message" in out && out.message) return { message: out.message };
  refresh();
  return {};
}

// ───────── ไฟล์เอกสารแนบ (หลายไฟล์) ─────────

export type FileFormState = { ok?: boolean; errors?: Partial<Record<string, string>>; message?: string };

export async function attachQuotationFiles(quotationId: string, _prev: FileFormState, fd: FormData): Promise<FileFormState> {
  const actor = await kbtActor("แนบไฟล์ใบเสนอค่าบริการ");
  if (!actor) return NO_PERMISSION;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const prepared = await prepareFiles(fd);
  if ("error" in prepared) return { errors: { file: prepared.error } };
  if (!prepared.uploads.length) return { errors: { file: "กรุณาเลือกไฟล์" } };
  const { uploads } = prepared;
  const title = uploads.length === 1 ? parsed.data.title : null;
  const r = await auditedTransaction(actor, (tx) => attachQuotationFilesTx(tx, quotationId, uploads, title, actor.actor)).catch((e: unknown) => {
    console.error("attachQuotationFiles failed", quotationId, e);
    return null;
  });
  if (!r || !("ok" in r)) {
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return r ? { message: r.message } : FAILED;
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

/** ฟอร์มใบเสนอเลือกสัญญาเดิม → ดึงเลขครั้งถัดไป/ตารางค่าบริการเดิม/ระยะที่มีผลปัจจุบัน (อ่านอย่างเดียว) */
export async function loadBaseContractAction(id: string): Promise<BaseContractInfo | null> {
  await getCurrentUser();
  return loadBaseContract(id);
}
