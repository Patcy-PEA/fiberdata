/**
 * รวมสถานที่ที่ชื่อต่างกันแค่เว้นวรรค/คำย่อ (กฎ siteKey) และอัปเดตคีย์จับคู่ชื่อ — npm run sites:dedupe
 * รันหลัง migrate ทุกครั้งที่กฎ siteKey เปลี่ยน; รันซ้ำได้ (ไม่มีอะไรต้องรวม = ไม่เปลี่ยนอะไร)
 * ทุกการเปลี่ยนแปลงบันทึก audit log (actor = sites:dedupe)
 */
import "dotenv/config";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { dedupeSitesTx } from "@/lib/sites/save";

async function main() {
  const r = await auditedTransaction({ actor: "sites:dedupe", role: "KBT", reason: "รวมสถานที่ที่ชื่อต่างกันแค่เว้นวรรค/คำย่อ" }, (tx) => dedupeSitesTx(tx));
  for (const m of r.merged) console.log(`รวม "${m.from}" → "${m.keep}"`);
  console.log(`รวม ${r.merged.length} แห่ง · อัปเดตคีย์ชื่อ ${r.rekeyed} แห่ง`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
