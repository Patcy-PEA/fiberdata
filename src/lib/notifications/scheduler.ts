import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { retentionStart } from "./categories";
import { expiryNotifications, otdrNotifications, type NotificationDraft } from "./rules";

const isoBangkok = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);

/**
 * แจ้งเตือนตามรอบเวลา — ควรรันวันละครั้ง (cron / Task Scheduler: `npm run notify:run`)
 * รันซ้ำได้: ใช้ dedupeKey กันแจ้งซ้ำ
 */
export async function runScheduledNotifications(now: Date = new Date()) {
  const today = isoBangkok(now);

  const [contracts, segments] = await Promise.all([
    db.contract.findMany({ where: { status: "ACTIVE", endDate: { not: null } }, include: { customer: true } }),
    db.fiberSegment.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        nodeA: true,
        nodeB: true,
        createdAt: true,
        coreAssignments: { select: { lossRecords: { select: { measuredAt: true }, orderBy: { measuredAt: "desc" }, take: 1 } } },
        documents: { where: { kind: "OTDR_RESULT", measuredAt: { not: null } }, select: { measuredAt: true }, orderBy: { measuredAt: "desc" }, take: 1 },
      },
    }),
  ]);

  const drafts: NotificationDraft[] = [
    ...expiryNotifications(
      contracts.map((c) => ({
        id: c.id,
        contractNo: c.contractNo,
        customerName: c.customer.companyName,
        endDate: c.endDate!.toISOString().slice(0, 10),
        status: c.status,
      })),
      today,
    ),
    ...otdrNotifications(
      segments.map((s) => {
        // ทดสอบล่าสุด = ค่า Loss ราย core หรือไฟล์ผล OTDR (ที่อาจไม่มีค่า Loss) วันที่ล่าสุด
        const last = [...s.coreAssignments.flatMap((ca) => ca.lossRecords.map((l) => l.measuredAt)), ...s.documents.flatMap((d) => (d.measuredAt ? [d.measuredAt] : []))].sort(
          (a, b) => b.getTime() - a.getTime(),
        )[0];
        return { id: s.id, nodeA: s.nodeA, nodeB: s.nodeB, lastTestedAt: last ? last.toISOString().slice(0, 10) : null, createdAt: isoBangkok(s.createdAt) };
      }),
      today,
    ),
  ];

  const { count } = await db.notification.createMany({
    data: drafts.map((d) => ({
      recipientUnit: d.recipientUnit,
      type: d.type,
      payload: d.payload as Prisma.InputJsonObject,
      sendEmail: d.sendEmail,
      dedupeKey: d.dedupeKey,
    })),
    skipDuplicates: true,
  });
  // เก็บแจ้งเตือนย้อนหลัง RETENTION_MONTHS เดือน — เก่ากว่านั้นลบ (สถานะอ่านแล้ว/แจ้งเตือนไม่ใช่ข้อมูลธุรกิจ จึงไม่ audit)
  const { count: pruned } = await db.notification.deleteMany({ where: { createdAt: { lt: retentionStart(now) } } });
  return { today, candidates: drafts.length, created: count, pruned };
}
