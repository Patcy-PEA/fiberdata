import type { AssetOwnerType } from "@/generated/prisma/enums";

export type PortCounts = { total: number; customer: number; pea: number; other: number; reserved: number; free: number };

type PortForCount = { ownerType: AssetOwnerType; contractId: string | null; reservation: { confirmedAt: Date | null } | null };

/** port ของใบที่รอ กบข. ยืนยัน (ยังไม่มีสัญญา) = reserved; ใบที่ยืนยันแล้ว/ผูกสัญญาแล้ว = นับตามเจ้าของ */
export function countPorts(total: number, ports: PortForCount[]): PortCounts {
  const held = (p: PortForCount) => !!p.reservation && !p.reservation.confirmedAt && !p.contractId;
  const n = (t: AssetOwnerType) => ports.filter((p) => !held(p) && p.ownerType === t).length;
  return { total, customer: n("CUSTOMER"), pea: n("PEA"), other: n("OTHER"), reserved: ports.filter(held).length, free: Math.max(0, total - ports.length) };
}
