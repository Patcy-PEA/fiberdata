/** รายการสัญญา — pure functions (ทดสอบได้โดยไม่ต้องมีฐานข้อมูล) */
import type { ContractStatus, ServiceType } from "@/generated/prisma/enums";
import { D, Money } from "@/lib/billing/money";
import type { RegionRef } from "@/lib/customers/compute";

/**
 * สถานะสำหรับแสดง/กรอง — สัญญาต่ออายุอัตโนมัติครั้งละ autoRenewYears ปี จนกว่าบริษัทจะทำเรื่องยกเลิก
 * จึงมีแค่ "ใช้งาน" กับ "ยกเลิก" (เลยวันสิ้นสุดแล้วก็ยังใช้งาน = ต่ออายุไปแล้ว)
 */
export type DisplayStatus = "ACTIVE" | "CANCELLED";

export type ContractListItem = {
  id: string;
  contractNo: string;
  customerId: string;
  companyName: string;
  status: ContractStatus;
  displayStatus: DisplayStatus;
  startDate: string | null;
  endDate: string | null;
  revisionNo: number;
  serviceTypes: ServiceType[];
  regions: RegionRef[];
  /** ค่าบริการต่อเดือน ณ วันนี้ของ revision ล่าสุด (string ของ Decimal) */
  /** จำนวนระยะของการแก้ไขครั้งล่าสุด */
  phaseCount: number;
  monthlyTotal: string | null;
};

export type ContractQuery = { q?: string; status?: string; region?: string; service?: string };

/** ยกเลิก → ยกเลิก; อื่น ๆ (รวม EXPIRED เดิมในฐานข้อมูล) → ใช้งาน เพราะสัญญาต่ออายุอัตโนมัติ */
export const displayStatus = (status: ContractStatus): DisplayStatus => (status === "CANCELLED" ? "CANCELLED" : "ACTIVE");

/** "บ.2/2569" → [2569, 2] ใช้เรียงปีล่าสุดก่อน แล้วเลขที่มากก่อน */
export function contractNoKey(no: string): [number, number] {
  const m = no.match(/(\d+)\s*\/\s*(\d{4})/);
  return m ? [Number(m[2]), Number(m[1])] : [0, 0];
}

export function sortContracts(items: ContractListItem[]): ContractListItem[] {
  return [...items].sort((a, b) => {
    const [ya, na] = contractNoKey(a.contractNo);
    const [yb, nb] = contractNoKey(b.contractNo);
    return yb - ya || nb - na || a.contractNo.localeCompare(b.contractNo, "th");
  });
}

const norm = (s: string) => s.toLowerCase().replace(/[\s.\-]/g, "");

/** ค้นเลขสัญญา/ชื่อบริษัท (ไม่สนช่องว่าง จุด ขีด), สถานะ, เขต, ประเภทบริการ */
export function filterContracts(items: ContractListItem[], query: ContractQuery): ContractListItem[] {
  const q = norm(query.q?.trim() ?? "");
  return items.filter((c) => {
    if (q && !norm(c.contractNo).includes(q) && !norm(c.companyName).includes(q)) return false;
    if (query.status && c.displayStatus !== query.status) return false;
    if (query.region && !c.regions.some((r) => r.code === query.region)) return false;
    if (query.service && !c.serviceTypes.includes(query.service as ServiceType)) return false;
    return true;
  });
}

export type ContractSummary = {
  count: number;
  /** เขตที่มีสัญญามากที่สุด (เสมอกัน → เขตเลขน้อยกว่า) */
  topByCount: { region: RegionRef; count: number } | null;
  /** เขตที่มีค่าบริการ/เดือนรวมมากที่สุด (string ของ Decimal) */
  topByValue: { region: RegionRef; total: string } | null;
  /** ค่าบริการ/เดือนรวมทุกสัญญา (string ของ Decimal) */
  total: string;
};

/**
 * สรุปรายการสัญญา — สัญญาที่คร่อมหลายเขตนับให้เขตแรก (เลขน้อยสุด) เขตเดียว จะได้ไม่นับซ้ำ/ไม่แบ่งเงินเอง
 * สัญญาที่ไม่ระบุเขตรวมใน count/total แต่ไม่เข้าอันดับเขต
 */
export function summarizeContracts(items: ContractListItem[]): ContractSummary {
  const byRegion = new Map<string, { region: RegionRef; count: number; total: Money }>();
  let total = new Money(0);
  for (const k of items) {
    const v = k.monthlyTotal ? D(k.monthlyTotal) : new Money(0);
    total = total.plus(v);
    const r = k.regions[0];
    if (!r) continue;
    const e = byRegion.get(r.code) ?? { region: r, count: 0, total: new Money(0) };
    e.count += 1;
    e.total = e.total.plus(v);
    byRegion.set(r.code, e);
  }
  const rows = [...byRegion.values()].sort((a, b) => a.region.index - b.region.index);
  const best = <T,>(pick: (e: (typeof rows)[number]) => T, gt: (a: T, b: T) => boolean) =>
    rows.reduce<(typeof rows)[number] | null>((m, e) => (!m || gt(pick(e), pick(m)) ? e : m), null);
  const c = best((e) => e.count, (a, b) => a > b);
  const t = best((e) => e.total, (a, b) => a.gt(b));
  return {
    count: items.length,
    topByCount: c ? { region: c.region, count: c.count } : null,
    topByValue: t && t.total.gt(0) ? { region: t.region, total: t.total.toString() } : null,
    total: total.toString(),
  };
}
