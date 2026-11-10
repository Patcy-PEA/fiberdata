/** รายการสัญญา — pure functions (ทดสอบได้โดยไม่ต้องมีฐานข้อมูล) */
import type { ContractStatus, ServiceType } from "@/generated/prisma/enums";
import { diffDays } from "@/lib/billing";
import type { RegionRef } from "@/lib/customers/compute";
import { EXPIRY_THRESHOLDS } from "@/lib/notifications/rules";

/** สัญญาใช้งานที่เหลือ ≤ 90 วัน ถือว่าใกล้หมดอายุ (ตรงกับเกณฑ์แจ้งเตือน REQUIREMENTS §9) */
export const NEAR_EXPIRY_DAYS: number = Math.max(...EXPIRY_THRESHOLDS);

/** สถานะสำหรับแสดง/กรอง — แยก "ใกล้หมดอายุ" ออกจาก "ใช้งาน" */
export type DisplayStatus = "ACTIVE" | "EXPIRING" | "EXPIRED" | "CANCELLED";

export type ContractListItem = {
  id: string;
  contractNo: string;
  customerId: string;
  companyName: string;
  status: ContractStatus;
  displayStatus: DisplayStatus;
  /** วันคงเหลือถึงวันสิ้นสุด (เฉพาะสัญญาใช้งานที่มีวันสิ้นสุด) */
  daysLeft: number | null;
  startDate: string | null;
  endDate: string | null;
  revisionNo: number;
  serviceTypes: ServiceType[];
  regions: RegionRef[];
  /** ค่าบริการต่อเดือน ณ วันนี้ของ revision ล่าสุด (string ของ Decimal) */
  monthlyTotal: string | null;
};

export type ContractQuery = { q?: string; status?: string; region?: string; service?: string };

export function displayStatus(status: ContractStatus, endDate: string | null, today: string): { displayStatus: DisplayStatus; daysLeft: number | null } {
  if (status !== "ACTIVE") return { displayStatus: status, daysLeft: null };
  if (!endDate) return { displayStatus: "ACTIVE", daysLeft: null };
  const left = diffDays(today, endDate);
  if (left < 0) return { displayStatus: "EXPIRED", daysLeft: null };
  return { displayStatus: left <= NEAR_EXPIRY_DAYS ? "EXPIRING" : "ACTIVE", daysLeft: left };
}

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
    if (query.status) {
      // "ใช้งาน" รวมสัญญาใกล้หมดอายุด้วย (ยังใช้งานอยู่)
      const ok = query.status === "ACTIVE" ? c.displayStatus === "ACTIVE" || c.displayStatus === "EXPIRING" : c.displayStatus === query.status;
      if (!ok) return false;
    }
    if (query.region && !c.regions.some((r) => r.code === query.region)) return false;
    if (query.service && !c.serviceTypes.includes(query.service as ServiceType)) return false;
    return true;
  });
}
