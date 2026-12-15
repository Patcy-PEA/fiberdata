import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shell/page-header";
import { NotificationSettingsForm } from "@/components/settings/notification-settings-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CATEGORIES_BY_UNIT, type NotifCategory } from "@/lib/notifications/categories";

export const metadata: Metadata = { title: "ตั้งค่าการแจ้งเตือน · Fiber Data" };

const HINT: Record<NotifCategory, string> = {
  TO_QUOTE: "กดส./กบข. ส่งใบยืนยันการเชื่อมต่อระบบสื่อสาร — รอ กบท. จัดทำใบเสนอ",
  TO_LINK: "การจองที่ยืนยันแล้วหรือพบว่าใช้งานอยู่ — รอ กบท. ผูกกับสัญญา",
  TO_CONFIRM: "การจองใหม่ที่รอ กบข. ยืนยันจอง",
  RESERVATION: "การจอง/การยืนยัน/การไม่รับจอง ที่ไม่ต้องดำเนินการต่อ",
  CHANGE: "เทคนิคเพิ่ม แก้ไข หรือลบ core / port / ทรัพย์สิน / ท่อ ที่เกี่ยวกับบริษัท",
  FAULT: "core หรือ port ชำรุด",
  CONTRACT: "เพิ่ม ปรับ หรือยกเลิกสัญญา",
  DOCUMENT: "มีเอกสารดาวน์โหลดใหม่",
  DUE: "สัญญา/หลักประกันใกล้ครบกำหนด และถึงรอบทดสอบ OTDR",
  OTHER: "การแจ้งเตือนอื่น ๆ",
};

async function Content() {
  await connection();
  const user = await getCurrentUser();
  const cats = CATEGORIES_BY_UNIT[user.unit];
  const muted = new Set((await db.notificationMute.findMany({ where: { unit: user.unit }, select: { category: true } })).map((m) => m.category));

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p role="note" className="rounded-control border border-brand-gold/40 bg-brand-gold/10 px-4 py-3 text-sm">
        การแจ้งเตือนผูกกับหน่วยงาน ({user.unitName}) — การตั้งค่านี้มีผลกับทุกคนในหน่วยงาน หมวดที่ปิดจะไม่ถูกสร้างตั้งแต่ตอนนี้ (รายการเดิมที่มีอยู่แล้วยังแสดงตามปกติ)
      </p>
      {cats.length === 0 ? (
        <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
          <p className="text-lg font-semibold">หน่วยงานของคุณไม่มีการแจ้งเตือนที่ตั้งค่าได้</p>
        </div>
      ) : (
        <NotificationSettingsForm options={cats.map((category) => ({ category, description: HINT[category], enabled: !muted.has(category) }))} />
      )}
    </div>
  );
}

export default function NotificationSettingsPage() {
  return (
    <>
      <PageHeader title="ตั้งค่าการแจ้งเตือน" description="เลือกประเภทการแจ้งเตือนที่ต้องการรับ" />
      <Suspense fallback={<Skeleton className="h-64 w-full max-w-3xl rounded-card" />}>
        <Content />
      </Suspense>
    </>
  );
}
