/**
 * ย้ายรายการ BANDWIDTH เดิมเข้าทะเบียนเส้นทาง + ผูก port เข้ากับเส้นทาง — npm run db:backfill-bw-routes
 * รันหลัง migrate ทุกครั้งที่ตั้งระบบ/อัปเดต; รันซ้ำได้ (ไม่มีอะไรต้องย้าย = ไม่เปลี่ยนอะไร); บันทึก audit log (actor = backfill)
 * --dry-run: พิมพ์ตัวเลขที่จะได้แล้ว rollback (ไม่เขียนข้อมูลจริง)
 */
import "dotenv/config";
import { auditedTransaction } from "@/lib/audit";
import { backfillBandwidthRoutesTx } from "@/lib/bandwidth/backfill";
import { db } from "@/lib/db";

class DryRun extends Error {}
const dryRun = process.argv.includes("--dry-run");

async function main() {
  let r: Awaited<ReturnType<typeof backfillBandwidthRoutesTx>> | undefined;
  try {
    await auditedTransaction({ actor: "backfill", role: "KBT", reason: "ย้ายเส้นทาง Bandwidth" }, async (tx) => {
      r = await backfillBandwidthRoutesTx(tx);
      if (dryRun) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }
  if (!r) throw new Error("backfill ไม่คืนผลลัพธ์");
  console.log(`${dryRun ? "[dry-run ไม่เขียนข้อมูล] " : ""}สร้างเส้นทาง ${r.routes} · ผูกรายการ ${r.lines} · ย้าย port ${r.ports} · port ที่จับคู่ไม่ได้ ${r.unmatchedPorts}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
