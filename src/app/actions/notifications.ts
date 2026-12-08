"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { categoryOf, retentionStart, type NotifCategory } from "@/lib/notifications/categories";

/**
 * ทำเครื่องหมายว่าอ่านแล้ว — เฉพาะแจ้งเตือนของหน่วยงานผู้ใช้
 * (สถานะอ่านแล้วไม่ใช่ข้อมูลธุรกิจ จึงไม่เขียน audit log)
 * category ระบุ = เฉพาะหมวดนั้น; ไม่ระบุ = ทั้งหมด
 */
export async function markAllNotificationsRead(category?: NotifCategory) {
  const user = await getCurrentUser();
  if (!category) {
    await db.notification.updateMany({ where: { recipientUnit: user.unit, readAt: null }, data: { readAt: new Date() } });
  } else {
    const unread = await db.notification.findMany({
      where: { recipientUnit: user.unit, readAt: null, createdAt: { gte: retentionStart(new Date()) } },
      select: { id: true, type: true, payload: true },
    });
    const ids = unread.filter((n) => categoryOf(n.type, user.unit, (n.payload ?? {}) as { todo?: unknown; text?: unknown }) === category).map((n) => n.id);
    if (ids.length) await db.notification.updateMany({ where: { id: { in: ids }, recipientUnit: user.unit }, data: { readAt: new Date() } });
  }
  refresh();
}

/** อ่านรายการเดียว — refreshAfter = false เมื่อกดลิงก์ไปหน้าอื่น (หน้าปลายทางโหลดใหม่เองอยู่แล้ว) */
export async function markNotificationRead(id: string | string[], refreshAfter = true) {
  const user = await getCurrentUser();
  await db.notification.updateMany({ where: { id: { in: Array.isArray(id) ? id : [id] }, recipientUnit: user.unit, readAt: null }, data: { readAt: new Date() } });
  if (refreshAfter) refresh();
}
