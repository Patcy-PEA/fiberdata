import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { BELL_LIMIT } from "@/lib/notifications/categories";
import { loadNotificationRows, toViews } from "@/lib/notifications/load";
import { NotificationBell } from "./notification-bell";

/** Server component: โหลดแจ้งเตือนของหน่วยงานผู้ใช้ (ต้องครอบด้วย <Suspense>) — ยังไม่อ่านก่อน รวมไม่เกิน 10 รายการ */
export async function Notifications() {
  await connection();
  const user = await getCurrentUser();
  const now = new Date();
  const rows = await loadNotificationRows(user.unit, now);
  const unread = rows.filter((r) => r.unread);
  const shown = [...unread, ...rows.filter((r) => !r.unread)].slice(0, BELL_LIMIT);
  const items = await toViews(shown, now);
  return <NotificationBell items={items} unreadCount={unread.length} total={rows.length} />;
}
