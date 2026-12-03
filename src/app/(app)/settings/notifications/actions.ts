"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/app/(app)/customers/actions";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORIES_BY_UNIT } from "@/lib/notifications/categories";
import { mutedFromChecked } from "@/lib/notifications/mute-input";

/** บันทึกหมวดแจ้งเตือนที่หน่วยงานของผู้ใช้เปิดรับ (ผลกับทุกคนในหน่วยงานเดียวกัน เพราะแจ้งเตือนผูกกับหน่วยงาน) */
export async function saveNotificationSettings(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (CATEGORIES_BY_UNIT[user.unit].length === 0) return { message: "หน่วยงานของคุณไม่มีการแจ้งเตือนที่ตั้งค่าได้" };
  const muted = mutedFromChecked(user.unit, fd.getAll("category").map(String));

  await auditedTransaction({ actor: user.id, role: user.role, unit: user.unit }, async (tx) => {
    const cur = await tx.notificationMute.findMany({ where: { unit: user.unit } });
    const have = new Set(cur.map((m) => m.category));
    const gone = cur.filter((m) => !muted.includes(m.category as never));
    for (const m of gone) await tx.notificationMute.delete({ where: { id: m.id } });
    for (const category of muted.filter((c) => !have.has(c))) await tx.notificationMute.create({ data: { unit: user.unit, category } });
  });
  refresh();
  return { ok: true };
}
