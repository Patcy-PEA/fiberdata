import type { AssetOwnerType, BandwidthPortStatus } from "@/generated/prisma/enums";

/** สถานะที่แสดง (สี/ป้าย/นับ): ว่าง = ไม่มีแถว; ชำรุด/จอง = status หรือ port ที่การจอง (reservationId) ถือไว้โดยยังไม่ผูกสัญญา; นอกนั้นตามผู้ใช้งาน */
export type PortState = AssetOwnerType | "RESERVED" | "FAULTY" | "FREE";

type PortLike = { status: BandwidthPortStatus; ownerType: AssetOwnerType | null; reservationId?: string | null; contractId?: string | null };

/** port ที่การจอง (Reservation) ถือไว้และยังไม่ผูกสัญญา = จอง; จองแล้วผูกสัญญา = นับตามเจ้าของ */
export const heldByReservation = (p: { reservationId?: string | null; contractId?: string | null }) => !!p.reservationId && !p.contractId;

export const portState = (p: PortLike | null | undefined): PortState => {
  if (!p) return "FREE";
  if (p.status === "FAULTY") return "FAULTY";
  if (p.status === "RESERVED" || heldByReservation(p)) return "RESERVED";
  return p.ownerType ?? "OTHER";
};

/** ป้ายสถานะ — คำเดียวกับแผง core ของ Fiber (ว่าง / กฟภ. ใช้งาน / ชำรุด / จอง / บริษัทใช้งาน) */
export const PORT_STATE_LABEL: Record<PortState, string> = {
  FREE: "ว่าง",
  PEA: "กฟภ. ใช้งาน",
  FAULTY: "ชำรุด",
  RESERVED: "จอง",
  CUSTOMER: "บริษัทใช้งาน",
  OTHER: "บริษัทใช้งาน",
};

/** สถานะที่ตั้งได้จากแผง (เรียงตามแผง core ของ Fiber) — "บริษัทใช้งาน" = CUSTOMER (ผูกสัญญา) หรือ OTHER (กรอกชื่อ) */
export const SETTABLE_PORT_STATES = ["FREE", "PEA", "FAULTY", "RESERVED", "CUSTOMER"] as const;
export type SettablePortState = (typeof SETTABLE_PORT_STATES)[number];

/** เหตุผลบังคับเมื่อตั้งชำรุด/จอง */
export const PORT_REASON_HINT = { FAULTY: "เช่น port เสีย/สายขาด รอซ่อม", RESERVED: "เช่น จองให้ลูกค้า … รอลงนามสัญญา" } as const;
