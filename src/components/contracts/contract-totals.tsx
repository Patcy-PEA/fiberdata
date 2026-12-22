import { D, formatBaht } from "@/lib/billing";
import type { ContractSummary } from "@/lib/contracts/compute";
import { StatCards } from "@/components/shell/stat-cards";

/** ยอดเงินแบบย่อให้การ์ดไม่ล้น: ตั้งแต่ 1 ล้านขึ้นไปแสดงเป็น "x.xx ล้านบาท" */
const short = (v: string) => (D(v).gte(1_000_000) ? `${D(v).div(1_000_000).toFixed(2)} ล้านบาท` : `${formatBaht(v)} บาท`);

/** การ์ดสรุปบนหน้ารายการสัญญา — รูปแบบเดียวกับ RouteTotals (Bandwidth) สรุปตามตัวกรองที่เลือก */
export function ContractTotals({ s }: { s: ContractSummary }) {
  const n = (v: number) => v.toLocaleString("en-US");
  const stats = [
    { label: "สัญญาทั้งหมด", value: n(s.count), unit: "ฉบับ" },
    {
      label: "เขตที่สัญญาเยอะที่สุด",
      value: s.topByCount?.region.code ?? "—",
      unit: s.topByCount ? `${n(s.topByCount.count)} ฉบับ` : "",
    },
    {
      label: "เขตที่ค่าบริการเยอะที่สุด",
      value: s.topByValue?.region.code ?? "—",
      unit: s.topByValue ? `${short(s.topByValue.total)}/เดือน` : "",
    },
    { label: "ค่าบริการทั้งหมด", value: formatBaht(s.total), unit: "บาท/เดือน" },
  ];
  return <StatCards stats={stats} />;
}
