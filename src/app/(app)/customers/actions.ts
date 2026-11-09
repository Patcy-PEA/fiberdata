"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import type { TX } from "@/lib/db";
import { parseContact, parseCustomer, type FieldErrors } from "@/lib/customers/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const NO_PERMISSION: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การแก้ไขข้อมูลลูกค้าทำได้เฉพาะ กบท." };

/** REQUIREMENTS §2: จัดการข้อมูลลูกค้า (CRUD, ผู้ประสานงาน, ที่อยู่) เฉพาะ กบท. */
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

export async function createCustomer(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  const parsed = parseCustomer(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const id = await auditedTransaction(actor, async (tx) => {
    if (await taxIdTaken(tx, parsed.data.taxId)) return null;
    const c = await tx.customer.create({ data: parsed.data, select: { id: true } });
    return c.id;
  });
  if (!id) return { errors: TAX_TAKEN, values: valuesOf(fd) };
  redirect(`/customers/${id}`);
}

export async function updateCustomer(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;
  const parsed = parseCustomer(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, async (tx) => {
    if (!(await tx.customer.findUnique({ where: { id }, select: { id: true } }))) return "missing" as const;
    if (await taxIdTaken(tx, parsed.data.taxId, id)) return "taken" as const;
    await tx.customer.update({ where: { id }, data: parsed.data });
    return "ok" as const;
  });
  if (result === "missing") return { message: "ไม่พบลูกค้ารายนี้ อาจถูกลบไปแล้ว" };
  if (result === "taken") return { errors: TAX_TAKEN, values: valuesOf(fd) };
  redirect(`/customers/${id}`);
}

/** ลบได้เฉพาะลูกค้าที่ไม่มีสัญญา/การจองท่อ/เอกสาร — ลบผู้ประสานงานทั้งหมดใน transaction เดียวกัน */
export async function deleteCustomer(id: string): Promise<FormState> {
  const actor = await kbtActor();
  if (!actor) return NO_PERMISSION;

  const result = await auditedTransaction(actor, async (tx) => {
    const c = await tx.customer.findUnique({
      where: { id },
      select: { _count: { select: { contracts: true, ductBookings: true, documents: true } } },
    });
    if (!c) return "missing" as const;
    const n = c._count;
    if (n.contracts || n.ductBookings || n.documents) return "linked" as const;
    // ลบทีละแถวเพื่อให้ audit log เก็บค่าเดิมของผู้ประสานงานแต่ละคน
    const contacts = await tx.customerContact.findMany({ where: { customerId: id }, select: { id: true } });
    for (const x of contacts) await tx.customerContact.delete({ where: { id: x.id } });
    await tx.customer.delete({ where: { id } });
    return "ok" as const;
  });
  if (result === "linked") return { message: "ลบไม่ได้ เพราะลูกค้ารายนี้มีสัญญา การจองท่อ หรือเอกสารผูกอยู่ — เปลี่ยนสถานะเป็น “ยกเลิกสัญญา” แทน" };
  if (result === "missing") return { message: "ไม่พบลูกค้ารายนี้ อาจถูกลบไปแล้ว" };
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
