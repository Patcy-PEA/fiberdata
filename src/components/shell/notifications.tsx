import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { BELL_LIMIT } from "@/lib/notifications/categories";
import { loadNotificationRows, toViews } from "@/lib/notifications/load";
import { NotificationBell } from "./notification-bell";

/** Server component: โหลดแจ้งเตือนของหน่วยงานผู้ใช้ (ต้องครอบด้วย <Suspense>) — ใหม่สุดก่อน รวมไม่เกิน 10 รายการ (การอ่านแล้วไม่ทำให้รายการขยับ) */
export async function Notifications() {
  await connection();
  const user = await getCurrentUser();
  const now = new Date();
  const rows = await loadNotificationRows(user.unit, now);
  const unread = rows.filter((r) => r.unread);
  const shown = rows.slice(0, BELL_LIMIT);
  const items = await toViews(shown, now);
  return <NotificationBell items={items} unreadCount={unread.length} total={rows.length} />;
}
