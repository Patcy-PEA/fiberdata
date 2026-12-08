import type { AssetOwnerType, BandwidthPortStatus } from "@/generated/prisma/enums";

/** สถานะที่แสดง (สี/ป้าย/นับ): ว่าง = ไม่มีแถว; ชำรุด/จอง = status หรือ port ของการจองที่รอ กบข. ยืนยันจอง (ยังไม่มีสัญญา); นอกนั้นตามผู้ใช้งาน */
export type PortState = AssetOwnerType | "RESERVED" | "FAULTY" | "FREE";

type HeldLike = { contractId?: string | null; reservation?: { confirmedAt: Date | null } | null };
type PortLike = HeldLike & { status: BandwidthPortStatus; ownerType: AssetOwnerType | null };

/** port ของการจองที่รอ กบข. ยืนยันจอง (ยังไม่มีสัญญา) = จอง; ใบที่ยืนยันแล้ว/ผูกสัญญาแล้ว = นับตามเจ้าของ (กติกาเดียวกับ PR #12/#18) */
export const heldByReservation = (p: HeldLike) => !!p.reservation && !p.reservation.confirmedAt && !p.contractId;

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

type PickLike = HeldLike & { status: BandwidthPortStatus; routeId: string | null };

/**
 * port ที่เลือกกำหนดสถานะพร้อมกันหลาย port ได้ (ปุ่ม "เลือกหลาย port" หน้าเส้นทาง — เหมือนหลาย core ของ Fiber):
 * ว่าง, ชำรุด/ป้ายจองเดิม, หรือ port ของเส้นทางนี้ที่ไม่ผูกสัญญา — ไม่รวม port ที่การจองถือไว้, ที่ผูกสัญญา (แก้ทีละ port ในแผงเดียว), ที่เป็นของเส้นทางอื่น
 */
export const bulkPickable = (p: PickLike | null | undefined, routeId: string, canEdit: boolean, heldByReservationRow = false): boolean => {
  if (!canEdit || heldByReservationRow) return false;
  if (!p) return true;
  if (p.reservation || p.contractId) return false;
  return p.status !== "IN_USE" || p.routeId === routeId;
};
