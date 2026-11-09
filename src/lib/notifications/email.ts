import type { OrgUnit } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

/**
 * ส่งอีเมลสำหรับแจ้งเตือนเรื่องสำคัญ (sendEmail = true) ที่ยังไม่ได้ส่ง
 *
 * TODO(email): ยังไม่ได้ตั้งค่า SMTP ขององค์กร — ตอนนี้ถ้าไม่มี transport จะไม่ส่งและไม่ทำเครื่องหมาย
 * ตั้งค่าอีเมลผู้รับต่อหน่วยงานผ่าน env: NOTIFY_EMAIL_KBT, NOTIFY_EMAIL_KBK, NOTIFY_EMAIL_KDS, NOTIFY_EMAIL_FINANCE, NOTIFY_EMAIL_KPR
 */
export type EmailTransport = (msg: { to: string; subject: string; text: string }) => Promise<void>;

export const recipientFor = (unit: OrgUnit) => process.env[`NOTIFY_EMAIL_${unit}`];

export async function deliverPendingEmails(transport?: EmailTransport) {
  const pending = await db.notification.findMany({ where: { sendEmail: true, emailedAt: null }, orderBy: { createdAt: "asc" } });
  if (!transport) return { pending: pending.length, sent: 0, skipped: "ยังไม่ได้ตั้งค่า email transport" };

  let sent = 0;
  for (const n of pending) {
    const to = recipientFor(n.recipientUnit);
    if (!to) continue;
    const text = (n.payload as { text?: string }).text ?? n.type;
    await transport({ to, subject: `[Fiber Data] ${text}`, text });
    await db.notification.update({ where: { id: n.id }, data: { emailedAt: new Date() } });
    sent++;
  }
  return { pending: pending.length, sent };
}
