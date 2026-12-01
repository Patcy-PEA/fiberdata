import { connection } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatRelativeTh } from "@/lib/format";
import { NotificationBell, type BellItem } from "./notification-bell";

const NAVY_TYPES = new Set(["ROUTE_CHANGED", "CORE_CHANGED", "OTDR_DUE"]);

/** Server component: โหลดแจ้งเตือนของหน่วยงานผู้ใช้ (ต้องครอบด้วย <Suspense>) */
export async function Notifications() {
  await connection();
  const user = await getCurrentUser();
  const rows = await db.notification.findMany({
    where: { recipientUnit: user.unit },
    orderBy: { createdAt: "desc" },
    take: 8,
  });
  const now = new Date();

  const items: BellItem[] = rows.map((n) => {
    const payload = (n.payload ?? {}) as { text?: string; href?: unknown };
    // ลิงก์เฉพาะเส้นทางภายใน (ขึ้นต้น "/" และไม่ใช่ "//" หรือ "/\" ที่เบราว์เซอร์ตีความเป็นโดเมนอื่น)
    const href = typeof payload.href === "string" && /^\/(?![/\\])/.test(payload.href) ? payload.href : undefined;
    return {
      id: n.id,
      href,
      text: payload.text ?? n.type,
      timeLabel: formatRelativeTh(n.createdAt, now),
      unread: n.readAt === null,
      tone: NAVY_TYPES.has(n.type) ? "navy" : "gold",
    };
  });

  return <NotificationBell items={items} />;
}
