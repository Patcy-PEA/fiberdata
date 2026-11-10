/** ป้ายภาษาไทยของฝั่งสัญญา (ใช้ได้ทั้ง server และ client) */
import type { CableType, CoreStatus, DocumentKind, GuaranteeType, QuantityUnit, RevisionType, ServiceType } from "@/generated/prisma/enums";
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

export const REVISION_TYPE_LABEL: Record<RevisionType, string> = {
  ORIGINAL: "สัญญาต้นฉบับ",
  AMENDMENT: "ข้อตกลงแก้ไขเพิ่มเติม",
  ATTACHMENT_CHANGE: "เอกสารแนบท้ายสัญญา (เปลี่ยนแปลง)",
};

export const GUARANTEE_TYPE_LABEL: Record<GuaranteeType, string> = { E_LG: "e-LG", PAPER: "หนังสือค้ำประกัน (กระดาษ)" };

export const QUANTITY_UNIT_LABEL: Record<QuantityUnit, string> = {
  CORE: "core",
  WAVELENGTH: "ความยาวคลื่น",
  MBPS: "Mbps",
  CABINET: "ตู้",
  SUBDUCT: "ท่อย่อย",
};

export const CABLE_LABEL: Record<CableType, string> = { ADSS: "ADSS", FIG8: "Fig-8", OPGW: "OPGW", SUBMARINE: "Submarine" };

export const CORE_STATUS_LABEL: Record<CoreStatus, string> = {
  PENDING: "รอระบุ",
  FREE: "ว่าง",
  RESERVED: "จอง",
  IN_USE: "ใช้งาน",
  PEA_INTERNAL: "กฟภ.ใช้เอง",
  FAULTY: "ชำรุด",
};

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  CONTRACT: "สัญญา",
  ANNEX: "ผนวก",
  E_LG: "e-LG",
  OTDR_RESULT: "ผล OTDR",
  LETTER: "จดหมาย",
  OTHER: "อื่น ๆ",
};

export const SERVICE_TYPE_LABEL =Object.fromEntries(SERVICE_TYPES.map((s) => [s.value, s.label])) as Record<ServiceType, string>;
export const SERVICE_ORDER = Object.fromEntries(SERVICE_TYPES.map((s, i) => [s.value, i])) as Record<ServiceType, number>;
