/**
 * คำนวณตัวเลข Dashboard จากข้อมูลสัญญา — pure functions (ทดสอบได้โดยไม่ต้องมีฐานข้อมูล)
 * รายได้ = ยอดเรียกเก็บตามตารางค่าบริการของสัญญา (ไม่รวม VAT) ไม่ใช่ยอดรับชำระจริง
 */
import {
  buildTimeline,
  monthlySchedule,
  Money,
  sum,
  type MoneyInput,
  type ServiceType,
  type YearMonth,
} from "@/lib/billing";

// ───────── กลุ่มบริการบน Dashboard (สีตาม DESIGN.md service colors) ─────────

export type ServiceGroup = "fiber" | "bw" | "site" | "duct";

export const SERVICE_GROUPS: { key: ServiceGroup; label: string; types: ServiceType[] }[] = [
  { key: "fiber", label: "Fiber optic", types: ["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH"] },
  { key: "bw", label: "Bandwidth", types: ["BANDWIDTH"] },
  { key: "site", label: "สถานที่", types: ["SITE"] },
  { key: "duct", label: "ท่อร้อยสาย", types: ["CONDUIT"] },
];

export const SERVICE_LABEL: Record<ServiceType, string> = {
  DARK_FIBER: "Dark Fiber",
  SUBMARINE: "Submarine",
  OPGW: "OPGW",
  WAVELENGTH: "Wavelength",
  BANDWIDTH: "Bandwidth",
  SITE: "สถานที่",
  CONDUIT: "ท่อร้อยสาย",
};

export const groupOf = (t: ServiceType): ServiceGroup => SERVICE_GROUPS.find((g) => g.types.includes(t))!.key;

// ───────── input ─────────

export type LineIn = { serviceType: ServiceType; monthlyAmount: MoneyInput };
export type PhaseIn = {
  phaseNo: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  monthlyTotal: MoneyInput;
  lines: LineIn[];
};
export type ContractIn = {
  id: string;
  contractNo: string;
  customerId: string;
  customerName: string;
  customerGroup: string | null;
  status: "ACTIVE" | "CANCELLED" | "EXPIRED";
  signedDate: string | null;
  endDate: string | null;
  /** เขตที่สัญญานี้ใช้งาน (อนุมานจากช่วงสายที่ผูกกับรายการบริการ) */
  regionCodes: string[];
  revisions: { revisionNo: number; phases: PhaseIn[] }[];
};

export type ServiceAmounts = Record<ServiceType, Money>;

const zeroAmounts = (): ServiceAmounts => ({
  DARK_FIBER: new Money(0),
  SUBMARINE: new Money(0),
  OPGW: new Money(0),
  WAVELENGTH: new Money(0),
  BANDWIDTH: new Money(0),
  SITE: new Money(0),
  CONDUIT: new Money(0),
});

/**
 * รายได้รายเดือนของสัญญาแยกตามประเภทบริการ
 * ใช้เส้นเวลาจาก buildTimeline (revision ใหม่ตัดของเดิม) แล้ว prorate รายรายการ
 * หมายเหตุ: ผลรวมรายรายการอาจต่างจากการ prorate ยอดรวมระยะได้ไม่เกินสตางค์ต่อรายการในเดือนไม่เต็ม
 */
export function contractRevenueByMonth(
  c: ContractIn,
  from: YearMonth,
  through: YearMonth,
): { byMonth: Map<YearMonth, ServiceAmounts>; warnings: string[] } {
  const { segments, warnings } = buildTimeline(
    c.revisions.map((r) => ({
      revisionNo: r.revisionNo,
      phases: r.phases.map((p) => ({
        phaseNo: p.phaseNo,
        effectiveStart: p.effectiveStart,
        effectiveEnd: p.effectiveEnd,
        monthlyTotal: p.monthlyTotal,
      })),
    })),
  );

  const byMonth = new Map<YearMonth, ServiceAmounts>();
  for (const seg of segments) {
    const phase = c.revisions.find((r) => r.revisionNo === seg.revisionNo)!.phases.find((p) => p.phaseNo === seg.phaseNo)!;
    for (const line of phase.lines) {
      const rows = monthlySchedule([{ start: seg.start, end: seg.end, monthly: line.monthlyAmount }], { from, through });
      for (const row of rows) {
        const acc = byMonth.get(row.month) ?? zeroAmounts();
        acc[line.serviceType] = acc[line.serviceType].plus(row.amount);
        byMonth.set(row.month, acc);
      }
    }
  }
  return { byMonth, warnings: warnings.map((w) => `${c.contractNo} ${w}`) };
}

export function totalOf(a: ServiceAmounts | undefined): Money {
  return a ? sum(Object.values(a)) : new Money(0);
}

export function groupTotals(a: ServiceAmounts | undefined): Record<ServiceGroup, Money> {
  const out = { fiber: new Money(0), bw: new Money(0), site: new Money(0), duct: new Money(0) };
  if (!a) return out;
  for (const [t, v] of Object.entries(a) as [ServiceType, Money][]) out[groupOf(t)] = out[groupOf(t)].plus(v);
  return out;
}

export function addAmounts(a: ServiceAmounts, b: ServiceAmounts | undefined): ServiceAmounts {
  if (!b) return a;
  const out = zeroAmounts();
  for (const t of Object.keys(out) as ServiceType[]) out[t] = a[t].plus(b[t]);
  return out;
}

/** รวมรายได้ทุกสัญญาในขอบเขต: เดือน → ประเภทบริการ */
export function aggregateRevenue(
  perContract: Map<string, Map<YearMonth, ServiceAmounts>>,
  contractIds: Iterable<string>,
): Map<YearMonth, ServiceAmounts> {
  const out = new Map<YearMonth, ServiceAmounts>();
  for (const id of contractIds) {
    for (const [ym, amounts] of perContract.get(id) ?? []) {
      out.set(ym, addAmounts(out.get(ym) ?? zeroAmounts(), amounts));
    }
  }
  return out;
}

// ───────── core ─────────

export type SegmentCoreIn = {
  regionCode: string | null;
  totalCores: number;
  /** นับตามสถานะ; PENDING = แถวที่ยังไม่มีเลข core */
  counts: Partial<Record<"PENDING" | "FREE" | "RESERVED" | "IN_USE" | "PEA_INTERNAL" | "FAULTY", number>>;
};

export type CoreSummary = {
  segments: number;
  total: number;
  inUse: number;
  pending: number;
  reserved: number;
  faulty: number;
  free: number;
};

/**
 * สรุป core: ใช้งาน = IN_USE + PEA_INTERNAL; รอระบุ = PENDING (แยก ไม่นับเป็นว่าง — REQUIREMENTS §3)
 * ว่าง = total − ใช้งาน − รอระบุ − จอง − ชำรุด (core ที่รอระบุจะไปใช้ core ว่างในอนาคต จึงหักออก)
 */
export function summarizeCores(segments: SegmentCoreIn[]): CoreSummary {
  const s: CoreSummary = { segments: segments.length, total: 0, inUse: 0, pending: 0, reserved: 0, faulty: 0, free: 0 };
  for (const seg of segments) {
    s.total += seg.totalCores;
    s.inUse += (seg.counts.IN_USE ?? 0) + (seg.counts.PEA_INTERNAL ?? 0);
    s.pending += seg.counts.PENDING ?? 0;
    s.reserved += seg.counts.RESERVED ?? 0;
    s.faulty += seg.counts.FAULTY ?? 0;
  }
  s.free = Math.max(0, s.total - s.inUse - s.pending - s.reserved - s.faulty);
  return s;
}

// ───────── สัญญา ─────────

export function isNearExpiry(endDate: string | null, today: string, days = 90): boolean {
  if (!endDate || endDate < today) return false;
  const diff = (Date.parse(endDate) - Date.parse(today)) / 86_400_000;
  return diff <= days;
}

/** % เปลี่ยนแปลง; null ถ้าฐานเป็น 0 */
export function pctChange(cur: Money, prev: Money): number | null {
  if (prev.isZero()) return null;
  return cur.minus(prev).dividedBy(prev).times(100).toNumber();
}
