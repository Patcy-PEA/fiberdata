import type { AssetOwnerType, BandwidthPortStatus } from "@/generated/prisma/enums";
import { portState, type PortState } from "./port-state";

export type PortCounts = { total: number; customer: number; pea: number; other: number; reserved: number; faulty: number; free: number };

type PortForCount = { status: BandwidthPortStatus; ownerType: AssetOwnerType | null; contractId: string | null; reservation: { confirmedAt: Date | null } | null };

/**
 * สรุปการใช้ port: จอง = port ของใบที่รอ กบข. ยืนยันจอง (ยังไม่มีสัญญา) หรือ status RESERVED (ตั้งจากแผง port);
 * ชำรุด = status FAULTY; ใบที่ยืนยันแล้ว/ผูกสัญญาแล้ว = นับตามเจ้าของ
 */
export function countPorts(total: number, ports: PortForCount[]): PortCounts {
  const n = (t: PortState) => ports.filter((p) => portState(p) === t).length;
  return { total, customer: n("CUSTOMER"), pea: n("PEA"), other: n("OTHER"), reserved: n("RESERVED"), faulty: n("FAULTY"), free: Math.max(0, total - ports.length) };
}
