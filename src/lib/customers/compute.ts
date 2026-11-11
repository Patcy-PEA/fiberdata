import type { ContractStatus, CustomerGroup } from "@/generated/prisma/enums";
import { fromDbDate } from "@/lib/billing";

export type RegionRef = { code: string; office: string; index: number };

/** สถานะคู่สัญญาคำนวณจากสัญญา (ไม่ได้กรอกเอง) */
export type DerivedStatus = "ACTIVE" | "INACTIVE" | "NONE";

/** มีสัญญาใช้งานอย่างน้อย 1 ฉบับ → ใช้งาน; มีสัญญาแต่ไม่มีฉบับที่ใช้งาน → ยกเลิกสัญญา; ยังไม่มีสัญญา → NONE */
export function deriveStatus(contractStatuses: ContractStatus[]): DerivedStatus {
  if (contractStatuses.includes("ACTIVE")) return "ACTIVE";
  return contractStatuses.length ? "INACTIVE" : "NONE";
}

export type CustomerListItem = {
  id: string;
  companyName: string;
  taxId: string | null;
  customerGroup: CustomerGroup | null;
  status: DerivedStatus;
  contactCount: number;
  contractCount: number;
  activeContractCount: number;
  /** ค่าบริการรวมต่อเดือน ณ วันนี้ ของสัญญาที่ใช้งาน (string ของ Decimal) */
  monthlyTotal: string;
  regions: RegionRef[];
};

export type CustomerQuery = { q?: string; group?: string; region?: string; status?: string };

export type Phase = { phaseNo: number; effectiveStart: Date | null; effectiveEnd: Date | null; monthlyTotal: { toString(): string } };

/** ค่าบริการต่อเดือนของ revision ล่าสุด ณ วันที่ today: ระยะที่ครอบวันนี้ หรือระยะแรกถ้ายังไม่เริ่ม / ระยะสุดท้ายถ้าเลยแล้ว */
export function currentMonthly(phases: Phase[], today: string): string | null {
  if (!phases.length) return null;
  const sorted = [...phases].sort((a, b) => a.phaseNo - b.phaseNo);
  const iso = (d: Date | null) => (d ? fromDbDate(d) : null);
  const hit = sorted.find((p) => (!iso(p.effectiveStart) || iso(p.effectiveStart)! <= today) && (!iso(p.effectiveEnd) || today <= iso(p.effectiveEnd)!));
  if (hit) return hit.monthlyTotal.toString();
  const first = iso(sorted[0].effectiveStart);
  return (first && today < first ? sorted[0] : sorted.at(-1)!).monthlyTotal.toString();
}

/** กรองรายการคู่สัญญา (pure) — ค้นชื่อ/เลขผู้เสียภาษี, กลุ่ม, เขต, สถานะ */
export function filterCustomers(items: CustomerListItem[], query: CustomerQuery): CustomerListItem[] {
  const q = query.q?.trim().toLowerCase().replace(/[\s-]/g, "") ?? "";
  return items.filter((c) => {
    if (q && !c.companyName.toLowerCase().replace(/[\s-]/g, "").includes(q) &&!(c.taxId ?? "").includes(q)) return false;
    if (query.group && c.customerGroup !== query.group) return false;
    if (query.status && c.status !== query.status) return false;
    if (query.region && !c.regions.some((r) => r.code === query.region)) return false;
    return true;
  });
}

