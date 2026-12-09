import { StatCards } from "@/components/shell/stat-cards";
import { formatBaht } from "@/lib/billing";
import type { CustomerListItem } from "@/lib/customers/compute";
import { GROUP_LABEL } from "@/lib/customers/labels";

const n = (v: number) => v.toLocaleString("en-US");

/** ค่ามากสุดของการนับ — เสมอกันเลือกตามลำดับที่เจอก่อน (เขตเรียงตามเลขเขตอยู่แล้ว) */
function top(counts: Map<string, number>) {
  let best: [string, number] | null = null;
  for (const e of counts) if (!best || e[1] > best[1]) best = e;
  return best;
}

/** การ์ดสรุปบนหน้ารายการบริษัท — สรุปตามตัวกรองที่เลือก (รูปแบบเดียวกับหน้าสัญญา) */
export function CustomerTotals({ items }: { items: CustomerListItem[] }) {
  const byRegion = new Map<string, number>();
  const byGroup = new Map<string, number>();
  for (const c of items) {
    for (const r of c.regions) byRegion.set(r.code, (byRegion.get(r.code) ?? 0) + 1);
    if (c.customerGroup) byGroup.set(c.customerGroup, (byGroup.get(c.customerGroup) ?? 0) + 1);
  }
  const region = top(byRegion);
  const group = top(byGroup);
  const priciest = items.reduce<CustomerListItem | null>((b, c) => (Number(c.monthlyTotal) > Number(b?.monthlyTotal ?? 0) ? c : b), null);

  return (
    <StatCards
      compact
      stats={[
        { label: "บริษัททั้งหมด", value: n(items.length), unit: "บริษัท" },
        { label: "เขตที่มีบริษัทมากที่สุด", value: region?.[0] ?? "—", unit: region ? `${n(region[1])} บริษัท` : "" },
        { label: "ประเภทบริษัทที่มากที่สุด", value: group ? GROUP_LABEL[group[0] as keyof typeof GROUP_LABEL] : "—", unit: group ? `${n(group[1])} บริษัท` : "" },
        { label: "บริษัทที่ค่าบริการมากที่สุด", value: priciest?.companyName ?? "—", unit: priciest ? `${formatBaht(priciest.monthlyTotal)} บาท/เดือน` : "" },
      ]}
    />
  );
}
