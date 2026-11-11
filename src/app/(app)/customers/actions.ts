"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import type { TX } from "@/lib/db";
import { deleteCustomerCascade } from "@/lib/customers/delete";
import { parseContact, parseCustomer, type FieldErrors } from "@/lib/customers/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const NO_PERMISSION: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การแก้ไขข้อมูลคู่สัญญาทำได้เฉพาะ กบท." };

/** REQUIREMENTS §2: จัดการข้อมูลคู่สัญญา (CRUD, ผู้ประสานงาน, ที่อยู่) เฉพาะ กบท. */
async function kbtActor() {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

const valuesOf = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

async function taxIdTaken(tx: TX, taxId: string | null, exceptId?: string) {
  if (!taxId) return false;
  const hit = await tx.customer.findFirst({ where: { taxId, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } });
  return !!hit;
}

const TAX_TAKEN: FieldErrors = { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" };

/** เขต/จังหวัดที่เลือกต้องมีอยู่จริง */
async function locationErrors(tx: TX, d: { regionId: string | null; provinceId: string | null }): Promise<FieldErrors | null> {
  const errors: FieldErrors = {};
  if (d.regionId && !(await tx.region.findUnique({ where: { id: d.regionId }, select: { id: true } }))) errors.regionId = "เขตไม่ถูกต้อง";
  if (d.provinceId && !(await tx.province.findUnique({ where: { id: d.provinceId }, select: { id: true } }))) errors.provinceId = "จังหวัดไม่ถูกต้อง";
  return Object.keys(errors).length ? errors : null;
}

export async function createCustomer(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  const parsed = parseCustomer(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, async (tx) => {
    const loc = await locationErrors(tx, parsed.data);
    if (loc) return { errors: loc };
    if (await taxIdTaken(tx, parsed.data.taxId)) return { errors: TAX_TAKEN };
    const c = await tx.customer.create({ data: parsed.data, select: { id: true } });
    return { id: c.id };
  });
  if ("errors" in result) return { errors: result.errors, values: valuesOf(fd) };
  redirect(`/customers/${result.id}`);
}

export async function updateCustomer(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  const parsed = parseCustomer(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, async (tx) => {
    if (!(await tx.customer.findUnique({ where: { id }, select: { id: true } }))) return "missing" as const;
    const loc = await locationErrors(tx, parsed.data);
    if (loc) return loc;
    if (await taxIdTaken(tx, parsed.data.taxId, id)) return TAX_TAKEN;
    await tx.customer.update({ where: { id }, data: parsed.data });
    return "ok" as const;
  });
  if (result === "missing") return { message: "ไม่พบคู่สัญญารายนี้ อาจถูกลบไปแล้ว" };
  if (result !== "ok") return { errors: result, values: valuesOf(fd) };
  redirect(`/customers/${id}`);
}

/** ลบคู่สัญญาพร้อมสัญญาและข้อมูลที่ผูกทั้งหมด (กรณีกรอกผิด) — เฉพาะ กบท.; ทุกแถวที่ลบบันทึก audit log ใน transaction เดียวกัน */
export async function deleteCustomer(id: string): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;

  const summary = await auditedTransaction({ ...actor, reason: "ลบคู่สัญญาพร้อมข้อมูลที่ผูก" }, (tx) => deleteCustomerCascade(tx, id)).catch((e: unknown) => {
    console.error("deleteCustomer failed", id, e);
    return undefined;
  });
  if (summary === undefined) return { message: "ลบไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
  if (summary === null) return { message: "ไม่พบคู่สัญญารายนี้ อาจถูกลบไปแล้ว" };
  redirect("/customers");
}

export async function saveContact(customerId: string, contactId: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  const parsed = parseContact(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, async (tx) => {
    if (contactId) {
      const x = await tx.customerContact.findUnique({ where: { id: contactId }, select: { customerId: true } });
      if (!x || x.customerId !== customerId) return "missing" as const;
      await tx.customerContact.update({ where: { id: contactId }, data: parsed.data });
    } else {
      if (!(await tx.customer.findUnique({ where: { id: customerId }, select: { id: true } }))) return "missing" as const;
      await tx.customerContact.create({ data: { ...parsed.data, customerId } });
    }
    return "ok" as const;
  });
  if (result === "missing") return { message: "ไม่พบข้อมูล อาจถูกลบไปแล้ว — โหลดหน้าใหม่อีกครั้ง" };
  refresh();
  return { ok: true };
}

export async function deleteContact(customerId: string, contactId: string): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  await auditedTransaction(actor, async (tx) => {
    const x = await tx.customerContact.findUnique({ where: { id: contactId }, select: { customerId: true } });
    if (x?.customerId === customerId) await tx.customerContact.delete({ where: { id: contactId } });
  });
  refresh();
  return { ok: true };
}
