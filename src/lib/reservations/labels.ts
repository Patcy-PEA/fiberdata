import type {
  ReservationKind,
  ReservationOrgKind,
  ReservationStatus,
} from "@/generated/prisma/enums";

export const RESERVATION_KIND_LABEL: Record<ReservationKind, string> = {
  FIBER: "Fiber",
  BANDWIDTH: "Bandwidth",
};

export const ORG_KIND_LABEL: Record<ReservationOrgKind, string> = {
  INTERNAL: "ภายใน กฟภ.",
  EXTERNAL: "ภายนอก",
};

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  OPEN: "รอเชื่อมต่อใช้งาน",
  CONFIRMED: "ยืนยันแล้ว",
  LINKED: "ผูกสัญญาแล้ว",
  CANCELLED: "ยกเลิก",
};

/** ป้ายสถานะใบจอง — ภายนอกที่ยืนยันแล้วรอผูกสัญญา: ใบพบใช้งานอยู่แล้วต่างจากใบจองที่ กบข. ยืนยัน */
export function reservationStatusText(r: { status: ReservationStatus; orgKind: ReservationOrgKind; observed: boolean }): string {
  if (r.status === "CONFIRMED" && r.orgKind === "EXTERNAL") return r.observed ? "ใช้อยู่แล้ว · รอผูกสัญญา" : "ยืนยันแล้ว · รอผูกสัญญา";
  return RESERVATION_STATUS_LABEL[r.status];
}
