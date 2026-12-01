import type { AssetOwnerType, BandwidthPortStatus } from "@/generated/prisma/enums";
import { portState, type PortState } from "./port-state";

export type PortCounts = { total: number; customer: number; pea: number; other: number; reserved: number; faulty: number; free: number };

/**
 * สรุปการใช้ port: จอง = port ที่การจอง (reservationId) ถือไว้โดยยังไม่ผูกสัญญา หรือ status RESERVED (ตั้งจากแผง port);
 * ชำรุด = status FAULTY; จองแล้วผูกสัญญา = นับตามเจ้าของ
 */
export function countPorts(total: number, ports: { status: BandwidthPortStatus; ownerType: AssetOwnerType | null; reservationId: string | null; contractId: string | null }[]): PortCounts {
  const n = (t: PortState) => ports.filter((p) => portState(p) === t).length;
  return { total, customer: n("CUSTOMER"), pea: n("PEA"), other: n("OTHER"), reserved: n("RESERVED"), faulty: n("FAULTY"), free: Math.max(0, total - ports.length) };
}
