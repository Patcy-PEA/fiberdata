/**
 * งานแจ้งเตือนตามรอบเวลา — รันวันละครั้ง: npm run notify:run
 * (สัญญาใกล้ครบกำหนด 90/60 วัน, ถึงรอบ OTDR, ส่งอีเมลเรื่องสำคัญที่ค้าง)
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { deliverPendingEmails } from "@/lib/notifications/email";
import { runScheduledNotifications } from "@/lib/notifications/scheduler";

async function main() {
  const scheduled = await runScheduledNotifications();
  const email = await deliverPendingEmails();
  console.log(JSON.stringify({ scheduled, email }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
