import { fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { DB, TX } from "@/lib/db";
import { siteKey } from "@/lib/sites/validate";
import { circuitKey } from "./validate";

export type Circuit = { key: string; origin: string; destination: string | null; mbps: string | null; circuitCount: number | null };

const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/**
 * วงจร Bandwidth ของสัญญา = รายการ BANDWIDTH ในฉบับแก้ไขล่าสุด (ทุกระยะ ไม่ซ้ำต้นทาง–ปลายทาง; Mbps จากระยะที่มีผล ณ วันนี้ก่อน)
 * ใช้ทั้งตอนเลือกวงจรให้ port และตอนแสดงว่าวงจรของ port ยังอยู่ในสัญญาหรือไม่
 */
export async function contractCircuits(client: TX | DB, contractIds: string[], today = todayBangkok()): Promise<Map<string, Circuit[]>> {
  const out = new Map<string, Circuit[]>();
  if (!contractIds.length) return out;
  const revs = await client.contractRevision.findMany({
    where: { contractId: { in: contractIds } },
    orderBy: { revisionNo: "desc" },
    distinct: ["contractId"],
    select: {
      contractId: true,
      phases: {
        orderBy: { phaseNo: "asc" },
        select: {
          effectiveStart: true,
          effectiveEnd: true,
          lineItems: { where: { serviceType: "BANDWIDTH" }, orderBy: { lineNo: "asc" }, select: { origin: true, destination: true, quantity: true, circuitCount: true } },
        },
      },
    },
  });
  for (const r of revs) {
    const phases = r.phases.map((p) => ({ ...p, effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : "0000-01-01", effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : "9999-12-31" }));
    const eff = effectivePhaseIndex(phases, today);
    const byKey = new Map<string, Circuit>();
    // ระยะที่มีผลก่อน แล้วค่อยระยะอื่น — วงจรที่ซ้ำในหลายระยะใช้ Mbps ของระยะที่มีผล
    for (const p of [phases[eff], ...phases.filter((_, i) => i !== eff)].filter(Boolean)) {
      for (const l of p.lineItems) {
        const key = circuitKey(l.origin, l.destination);
        if (!byKey.has(key)) byKey.set(key, { key, origin: l.origin, destination: l.destination, mbps: l.quantity?.toString() ?? null, circuitCount: l.circuitCount });
      }
    }
    out.set(r.contractId, [...byKey.values()]);
  }
  return out;
}

/** siteKey ของชื่อหลัก/ชื่ออื่นของสถานที่ → id สถานที่ */
export async function siteKeyMap(client: TX | DB): Promise<Map<string, string>> {
  const sites = await client.site.findMany({ select: { id: true, nameKey: true, aliases: { select: { nameKey: true } } } });
  return new Map(sites.flatMap((s) => [s.nameKey, ...s.aliases.map((a) => a.nameKey)].map((k) => [k, s.id] as const)));
}

/** จุด (สถานที่) ของวงจร: ต้นทาง ถ้าไม่ตรงสถานที่ใดใช้ปลายทาง; ไม่ตรงเลย = undefined */
export const pointIdFor = (m: Map<string, string>, origin: string, destination: string | null) => m.get(siteKey(origin)) ?? (destination ? m.get(siteKey(destination)) : undefined);
