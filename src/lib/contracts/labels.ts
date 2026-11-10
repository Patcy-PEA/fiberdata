/** ป้ายภาษาไทยของฝั่งสัญญา (ใช้ได้ทั้ง server และ client) */
import type { ServiceType } from "@/generated/prisma/enums";
import type { DisplayStatus } from "./compute";

/** ตัวเลือกตัวกรองสถานะ — "ใช้งาน" รวมสัญญาใกล้หมดอายุด้วย */
export const CONTRACT_STATUS_FILTERS: { value: DisplayStatus; label: string }[] = [
  { value: "ACTIVE", label: "ใช้งาน" },
  { value: "EXPIRING", label: "ใกล้หมดอายุ" },
  { value: "EXPIRED", label: "หมดอายุ" },
  { value: "CANCELLED", label: "ยกเลิก" },
];

export const DISPLAY_STATUS_LABEL: Record<DisplayStatus, string> = {
  ACTIVE: "ใช้งาน",
  EXPIRING: "ใกล้หมดอายุ",
  EXPIRED: "หมดอายุ",
  CANCELLED: "ยกเลิก",
};

/** ลำดับตาม REQUIREMENTS §3 ServiceLineItem.service_type */
export const SERVICE_TYPES: { value: ServiceType; label: string }[] = [
  { value: "DARK_FIBER", label: "Dark Fiber" },
  { value: "SUBMARINE", label: "Submarine" },
  { value: "OPGW", label: "OPGW" },
  { value: "WAVELENGTH", label: "Wavelength" },
  { value: "BANDWIDTH", label: "Bandwidth" },
  { value: "SITE", label: "สถานที่" },
  { value: "CONDUIT", label: "ท่อร้อยสาย" },
];

export const SERVICE_TYPE_LABEL = Object.fromEntries(SERVICE_TYPES.map((s) => [s.value, s.label])) as Record<ServiceType, string>;
export const SERVICE_ORDER = Object.fromEntries(SERVICE_TYPES.map((s, i) => [s.value, i])) as Record<ServiceType, number>;
