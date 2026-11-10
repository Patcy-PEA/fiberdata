"use server";

import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { DocumentKind } from "@/generated/prisma/enums";
import { createContractTx, reviseContractTx } from "@/lib/contracts/save";
import { parseHeader, parseRevision, type AttachmentDraft, type ContractHeaderDraft, type FieldErrors, type RevisionDraft } from "@/lib/contracts/validate";
import type { DocumentInputBase } from "@/lib/documents/save";

/** ผลของ action ที่ใช้กับ useActionState — ฟอร์มเก็บค่าใน state ของตัวเอง จึงไม่ต้องคืนค่าที่กรอก */
export type ContractFormState = { errors?: FieldErrors; message?: string };

const NO_PERMISSION: ContractFormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การสร้าง/แก้ไขสัญญาทำได้เฉพาะ กบท." };
const FAILED: ContractFormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** REQUIREMENTS §2: สร้าง/แก้ไขสัญญาและการแก้ไขเพิ่มเติม เฉพาะ กบท. */
async function kbtActor(reason?: string) {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return { actor: user.id, role: user.role, unit: user.unit, reason };
}

function payload<T>(fd: FormData): T | null {
  try {
    return JSON.parse(String(fd.get("payload") ?? "")) as T;
  } catch {
    return null;
  }
}

/**
 * ไฟล์แนบจากฟอร์ม → ข้อมูลเอกสาร (ยังไม่ตรวจว่าไฟล์มีจริง — save.ts ตรวจใน transaction)
 * ไม่มีไฟล์ → null; ข้อมูลผิดรูป → ข้อความ error ของช่อง attachment
 */
function parseAttachment(a: AttachmentDraft | null | undefined): { ok: true; data: DocumentInputBase | null } | { ok: false; error: string } {
  if (!a) return { ok: true, data: null };
  if (typeof a.key !== "string" || !a.key) return { ok: false, error: "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่" };
  if (!(Object.values(DocumentKind) as string[]).includes(a.kind)) return { ok: false, error: "ประเภทเอกสารไม่ถูกต้อง" };
  const annexNo = a.kind === "ANNEX" ? Number(a.annexNo) : null;
  if (a.kind === "ANNEX" && !(Number.isInteger(annexNo) && annexNo! >= 1 && annexNo! <= 8)) return { ok: false, error: "กรุณาระบุเลขที่ภาคผนวก 1–8" };
  const title = String(a.title ?? "").trim().slice(0, 200) || null;
  const fileName = String(a.fileName ?? "").trim().slice(0, 255) || "ไฟล์แนบ";
  return { ok: true, data: { key: a.key, fileName, mimeType: String(a.mimeType ?? ""), sizeBytes: Number(a.sizeBytes) || 0, kind: a.kind, annexNo, title } };
}

export async function createContract(_prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const actor = await kbtActor("สร้างสัญญาใหม่");
  if (!actor) return NO_PERMISSION;
  const p = payload<{ header: ContractHeaderDraft; revision: RevisionDraft; attachment?: AttachmentDraft | null }>(fd);
  if (!p) return FAILED;
  const h = parseHeader(p.header);
  const r = parseRevision({ ...p.revision, revisionType: "ORIGINAL" });
  const a = parseAttachment(p.attachment);
  if (!h.ok || !r.ok || !a.ok) return { errors: { ...(h.ok ? {} : h.errors), ...(r.ok ? {} : r.errors), ...(a.ok ? {} : { attachment: a.error }) } };

  const out = await auditedTransaction(actor, (tx) => createContractTx(tx, h.data, r.data, todayIso(), a.data)).catch((e: unknown) => {
    console.error("createContract failed", e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${out.id}`);
}

export async function reviseContract(contractId: string, _prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const p = payload<{ revision: RevisionDraft; attachment?: AttachmentDraft | null }>(fd);
  if (!p) return FAILED;
  if (p.revision.revisionType === "ORIGINAL") return { errors: { revisionType: "เลือกประเภทการแก้ไข" } };
  const actor = await kbtActor(p.revision.note.trim() || "แก้ไขสัญญา");
  if (!actor) return NO_PERMISSION;
  const r = parseRevision(p.revision);
  const a = parseAttachment(p.attachment);
  if (!r.ok || !a.ok) return { errors: { ...(r.ok ? {} : r.errors), ...(a.ok ? {} : { attachment: a.error }) } };

  const out = await auditedTransaction(actor, (tx) => reviseContractTx(tx, contractId, r.data, todayIso(), a.data)).catch((e: unknown) => {
    console.error("reviseContract failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${contractId}${out.revisionNo != null ? `?rev=${out.revisionNo}` : ""}`);
}
