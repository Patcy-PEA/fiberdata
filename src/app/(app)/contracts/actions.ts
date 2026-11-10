"use server";

import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createContractTx, reviseContractTx } from "@/lib/contracts/save";
import { parseHeader, parseRevision, type ContractHeaderDraft, type FieldErrors, type RevisionDraft } from "@/lib/contracts/validate";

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

export async function createContract(_prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const actor = await kbtActor("สร้างสัญญาใหม่");
  if (!actor) return NO_PERMISSION;
  const p = payload<{ header: ContractHeaderDraft; revision: RevisionDraft }>(fd);
  if (!p) return FAILED;
  const h = parseHeader(p.header);
  const r = parseRevision({ ...p.revision, revisionType: "ORIGINAL" });
  if (!h.ok || !r.ok) return { errors: { ...(h.ok ? {} : h.errors), ...(r.ok ? {} : r.errors) } };

  const out = await auditedTransaction(actor, (tx) => createContractTx(tx, h.data, r.data, todayIso())).catch((e: unknown) => {
    console.error("createContract failed", e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${out.id}`);
}

export async function reviseContract(contractId: string, _prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const p = payload<{ revision: RevisionDraft }>(fd);
  if (!p) return FAILED;
  if (p.revision.revisionType === "ORIGINAL") return { errors: { revisionType: "เลือกประเภทการแก้ไข" } };
  const actor = await kbtActor(p.revision.note.trim() || "แก้ไขสัญญา");
  if (!actor) return NO_PERMISSION;
  const r = parseRevision(p.revision);
  if (!r.ok) return { errors: r.errors };

  const out = await auditedTransaction(actor, (tx) => reviseContractTx(tx, contractId, r.data, todayIso())).catch((e: unknown) => {
    console.error("reviseContract failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${contractId}?tab=revisions`);
}
