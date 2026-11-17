/**
 * งานแจ้งเตือนตามรอบเวลา — รันวันละครั้ง: npm run notify:run
 * (สัญญาใกล้ครบกำหนด 90/60 วัน, ถึงรอบ OTDR, ส่งอีเมลเรื่องสำคัญที่ค้าง,
 *  คืน core ของสัญญาที่ยกเลิกเมื่อถึงวันยกเลิกมีผล)
 */
import "dotenv/config";
import { auditedTransaction } from "@/lib/audit";
import { releaseDueCancellationsTx } from "@/lib/contracts/cancel";
import { db } from "@/lib/db";
import { deliverPendingEmails } from "@/lib/notifications/email";
import { runScheduledNotifications } from "@/lib/notifications/scheduler";

const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

async function main() {
  const coresReleased = await auditedTransaction({ actor: "notify:run", role: "KBT", reason: "คืน core ของสัญญาที่ยกเลิก (ถึงวันยกเลิกมีผล)" }, (tx) => releaseDueCancellationsTx(tx, todayBangkok()));
  const scheduled = await runScheduledNotifications();
  const email = await deliverPendingEmails();
  console.log(JSON.stringify({ coresReleased, scheduled, email }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
