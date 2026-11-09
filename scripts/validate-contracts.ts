/**
 * ตรวจไฟล์สัญญา data/contracts/*.json ก่อน seed — npm run contracts:check [dir]
 * 1) ผลรวมรายการ = monthlyTotal ทุกระยะ
 * 2) รายการที่มีรายละเอียด: คำนวณตามอัตรา (lineMonthlyCharge) = ยอดในเอกสาร
 * 3) มูลค่าทั้งสัญญาของแต่ละ revision (ตั้งแต่วันเริ่มของ revision) และหลักประกัน 10% ปัดขึ้น = ตัวเลขในเอกสาร
 */
import { join } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { buildTimeline, guaranteeAmount, lineMonthlyCharge, sum, totalContractValue, D } from "@/lib/billing";
import type { ContractFile } from "../prisma/seed-contracts";

const dir = process.argv[2] ?? join(process.cwd(), "data", "contracts");
let problems = 0;
const bad = (msg: string) => {
  problems++;
  console.log(`  ✗ ${msg}`);
};

for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const c = JSON.parse(readFileSync(join(dir, f), "utf8")) as ContractFile;
  console.log(`\n${c.contractNo} — ${c.customer.companyName}  (${f})`);
  for (const rev of [...c.revisions].sort((a, b) => a.revisionNo - b.revisionNo)) {
    for (const p of rev.phases) {
      const s = sum(p.lines.map((l) => l.monthlyAmount));
      const tag = `ครั้งที่ ${rev.revisionNo} ระยะ ${p.phaseNo}`;
      if (!s.eq(D(p.monthlyTotal))) bad(`${tag}: รวมรายการ ${s.toFixed(2)} ≠ monthlyTotal ${p.monthlyTotal}`);
      for (const l of p.lines) {
        if (!l.quantity || !l.rate) continue;
        if (["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH", "CONDUIT"].includes(l.serviceType) && !l.distanceKm) continue;
        try {
          const calc = lineMonthlyCharge({
            serviceType: l.serviceType,
            quantity: l.quantity,
            distanceKm: l.distanceKm,
            circuitCount: l.circuitCount,
            rate: l.rate,
            shareRatio: l.shareRatio,
          });
          if (!calc.eq(D(l.monthlyAmount))) {
            const msg = `${tag}: ${l.origin} → ${l.destination ?? ""} คำนวณได้ ${calc.toFixed(2)} ≠ ${l.monthlyAmount}`;
            if (l.docDiscrepancy) console.log(`  ⚠ ${msg} (${l.docDiscrepancy})`);
            else bad(msg);
          }
        } catch (e) {
          bad(`${tag}: ${l.origin} — ${(e as Error).message}`);
        }
      }
    }
    if (rev.totalContractValue) {
      // ถ้าเอกสารคิดมูลค่าถึงวันอื่น (เช่น อายุสัญญา ณ วันลงนาม) ตัด/ยืดระยะสุดท้ายให้ตรงวันนั้น
      const end = rev.valuePeriodEnd;
      const phases = rev.phases
        .filter((p) => !end || !p.effectiveStart || p.effectiveStart <= end)
        .map((p, i, arr) => ({
          ...p,
          effectiveEnd: end && (i === arr.length - 1 || (p.effectiveEnd && p.effectiveEnd > end)) ? end : p.effectiveEnd,
        }));
      const { segments, warnings } = buildTimeline([{ revisionNo: rev.revisionNo, phases }]);
      if (warnings.length) {
        console.log(`  · ครั้งที่ ${rev.revisionNo}: ${warnings.join("; ")}`);
      } else {
        const total = totalContractValue(segments);
        const ok = total.eq(D(rev.totalContractValue));
        const known = !ok && rev.valueDiscrepancy;
        console.log(
          `  ${ok ? "✓" : known ? "⚠" : "✗"} ครั้งที่ ${rev.revisionNo} มูลค่าทั้งสัญญา คำนวณ ${total.toFixed(2)} / เอกสาร ${rev.totalContractValue}${known ? ` (${rev.valueDiscrepancy})` : ""}`,
        );
        if (!ok && !known) problems++;
      }
      if (rev.guaranteeAmount) {
        const g = guaranteeAmount(rev.totalContractValue);
        const ok = g.eq(D(rev.guaranteeAmount));
        console.log(`  ${ok ? "✓" : "✗"} ครั้งที่ ${rev.revisionNo} หลักประกัน 10% ${g.toFixed(2)} / เอกสาร ${rev.guaranteeAmount}`);
        if (!ok) problems++;
      }
    }
  }
}
console.log(`\n${problems ? `พบ ${problems} จุดที่ไม่ตรง` : "ตรงทั้งหมด"}`);
process.exitCode = problems ? 1 : 0;
