import type { AssetOwnerType, BandwidthPortStatus } from "@/generated/prisma/enums";

/** สถานะ port ที่แสดง (สี/ป้าย/นับ): ว่าง = ไม่มีแถว; ชำรุด/จอง = status; นอกนั้นตามผู้ใช้งาน */
export type PortState = AssetOwnerType | "RESERVED" | "FAULTY" | "FREE";

export const portState = (p: { status: BandwidthPortStatus; ownerType: AssetOwnerType | null } | null | undefined): PortState =>
  !p ? "FREE" : p.status === "FAULTY" || p.status === "RESERVED" ? p.status : (p.ownerType ?? "OTHER");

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
