"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/app/(app)/customers/actions";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { parseUser } from "@/lib/users/validate";

const NO_PERMISSION: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การจัดการผู้ใช้งานทำได้เฉพาะ กบท." };
const LAST_KBT: FormState = { message: "ต้องมีผู้ใช้สิทธิ์ กบท. ที่เปิดใช้งานอย่างน้อย 1 คน" };
const EMAIL_TAKEN: FormState = { errors: { email: "อีเมลนี้มีในระบบแล้ว" } };

/** บันทึกผู้ใช้ — id ว่าง = เพิ่มใหม่; เฉพาะ กบท. (REQUIREMENTS §2) */
export async function saveUser(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return NO_PERMISSION;
  const parsed = parseUser(fd);
  const values = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  if (!parsed.ok) return { errors: parsed.errors, values };
  const d = parsed.data;

  const result = await auditedTransaction({ actor: user.id, role: user.role }, async (tx) => {
    const dup = await tx.appUser.findFirst({ where: { email: d.email, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (dup) return EMAIL_TAKEN;
    if (!id) {
      await tx.appUser.create({ data: d });
      return null;
    }
    const cur = await tx.appUser.findUnique({ where: { id } });
    if (!cur) return { message: "ไม่พบผู้ใช้รายนี้ อาจถูกลบไปแล้ว" };
    // ห้ามทำให้ไม่เหลือ กบท. ที่ใช้งานได้
    if (cur.role === "KBT" && cur.active && (d.role !== "KBT" || !d.active)) {
      if ((await tx.appUser.count({ where: { role: "KBT", active: true, NOT: { id } } })) === 0) return LAST_KBT;
    }
    await tx.appUser.update({ where: { id }, data: d });
    return null;
  });
  if (result) return { ...result, values };
  refresh();
  return { ok: true };
}
