"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** ทำเครื่องหมายว่าอ่านแล้ว — เฉพาะแจ้งเตือนของหน่วยงานผู้ใช้ (สถานะอ่านแล้วไม่ใช่ข้อมูลธุรกิจ จึงไม่เขียน audit log) */
export async function markAllNotificationsRead() {
  const user = await getCurrentUser();
  await db.notification.updateMany({ where: { recipientUnit: user.unit, readAt: null }, data: { readAt: new Date() } });
  refresh();
}
