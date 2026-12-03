import type { DB, TX } from "@/lib/db";
import { muteKey } from "./mute";

/** หมวดที่ปิดรับของทุกหน่วยงาน — ใช้ตัดแจ้งเตือนก่อนสร้าง (ส่ง tx เมื่ออยู่ใน auditedTransaction) */
export async function loadMuted(client: Pick<TX, "notificationMute"> | Pick<DB, "notificationMute">): Promise<Set<string>> {
  const rows = await client.notificationMute.findMany({ select: { unit: true, category: true } });
  return new Set(rows.map((r) => muteKey(r.unit, r.category)));
}
