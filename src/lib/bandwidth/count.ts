import type { AssetOwnerType } from "@/generated/prisma/enums";

export type PortCounts = { total: number; customer: number; pea: number; other: number; reserved: number; free: number };

/** port ที่จองไว้และยังไม่ผูกสัญญา = reserved (ไม่นับเป็นผู้ใช้งาน); จองแล้วผูกสัญญา = นับตามเจ้าของ */
export function countPorts(total: number, ports: { ownerType: AssetOwnerType; reservationId: string | null; contractId: string | null }[]): PortCounts {
  const held = (p: { reservationId: string | null; contractId: string | null }) => !!p.reservationId && !p.contractId;
  const n = (t: AssetOwnerType) => ports.filter((p) => !held(p) && p.ownerType === t).length;
  return { total, customer: n("CUSTOMER"), pea: n("PEA"), other: n("OTHER"), reserved: ports.filter(held).length, free: Math.max(0, total - ports.length) };
}
