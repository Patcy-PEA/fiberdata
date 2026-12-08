/** รายการสัญญา — pure functions (ทดสอบได้โดยไม่ต้องมีฐานข้อมูล) */
import type { ContractStatus, ServiceType } from "@/generated/prisma/enums";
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
