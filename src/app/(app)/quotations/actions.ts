"use server";

import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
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
