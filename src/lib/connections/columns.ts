/** คอลัมน์ของตารางรายการใช้บริการในใบยืนยันการเชื่อมต่อ — แยกตามประเภทบริการ (pure; ใช้ทั้งหน้าจอและไฟล์ส่งออก) */
import type { CableType, QuantityUnit, ServiceType } from "@/generated/prisma/enums";

export type ColKey = "cableType" | "origin" | "destination" | "distanceKm" | "quantity" | "circuitCount" | "identifiers" | "note";
/** weight = สัดส่วนความกว้างในไฟล์ส่งออก (ตามแบบฟอร์มเปล่า); optional = ซ่อนในไฟล์ส่งออกเมื่อไม่มีแถวไหนกรอก */
export type Column = { key: ColKey; label: string; weight: number; optional?: boolean };

const route: Column[] = [
  { key: "origin", label: "ต้นทาง", weight: 20 },
  { key: "destination", label: "ปลายทาง", weight: 22 },
];
const note: Column = { key: "note", label: "หมายเหตุ", weight: 14, optional: true };
const fiber: Column[] = [
  ...route,
  { key: "quantity", label: "จำนวน (core)", weight: 13 },
  { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 11 },
  { key: "identifiers", label: "หมายเลข core", weight: 12 },
  note,
];

export const SERVICE_COLUMNS: Record<ServiceType, Column[]> = {
  DARK_FIBER: fiber,
  SUBMARINE: fiber,
  OPGW: fiber,
  WAVELENGTH: [...route, { key: "quantity", label: "จำนวน (ความยาวคลื่น)", weight: 16 }, { key: "identifiers", label: "หมายเลข / ความยาวคลื่น", weight: 20 }, note],
  BANDWIDTH: [
    { key: "origin", label: "ต้นทาง", weight: 21 },
    { key: "destination", label: "ปลายทาง", weight: 24 },
    { key: "quantity", label: "Mbps", weight: 19 },
    { key: "circuitCount", label: "วงจร", weight: 11 },
    { key: "identifiers", label: "หมายเลข port", weight: 12 },
    note,
  ],
  SITE: [
    { key: "origin", label: "สถานที่", weight: 35 },
    { key: "note", label: "รายละเอียดอุปกรณ์", weight: 28 },
    { key: "quantity", label: "จำนวน (ตู้)", weight: 23 },
  ],
  CONDUIT: [
    { key: "origin", label: "รายการ", weight: 46 },
    { key: "quantity", label: "จำนวน (ท่อย่อย)", weight: 20 },
    { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 19 },
    note,
  ],
};

export const UNIT_OF: Record<ServiceType, QuantityUnit> = {
  DARK_FIBER: "CORE",
  SUBMARINE: "CORE",
  OPGW: "CORE",
  WAVELENGTH: "WAVELENGTH",
  BANDWIDTH: "MBPS",
  SITE: "CABINET",
  CONDUIT: "SUBDUCT",
};

/** ชนิดสายตั้งต้นของบริการที่มีคอลัมน์ชนิดสาย */
export const DEFAULT_CABLE: Partial<Record<ServiceType, CableType>> = { DARK_FIBER: "ADSS", SUBMARINE: "SUBMARINE", OPGW: "OPGW" };

/** ชื่อบริการในหน้าจอ (สั้น) */
export const SERVICE_TITLE: Record<ServiceType, string> = {
  DARK_FIBER: "เส้นใยแก้วนำแสง",
  SUBMARINE: "Submarine",
  OPGW: "OPGW",
  WAVELENGTH: "Wavelength",
  BANDWIDTH: "Bandwidth",
  SITE: "สถานที่",
  CONDUIT: "ท่อร้อยสาย",
};

/** ชื่อบริการเต็มในไฟล์ PDF/Word (ตามแบบฟอร์มเปล่าของ กฟภ.) */
export const SERVICE_TITLE_DOC: Record<ServiceType, string> = {
  DARK_FIBER: "เส้นใยแก้วนำแสง",
  SUBMARINE: "เส้นใยแก้วนำแสง (Submarine)",
  OPGW: "เส้นใยแก้วนำแสง (OPGW)",
  WAVELENGTH: "เส้นใยแก้วนำแสง แบบช่องสัญญาณ (Wavelength)",
  BANDWIDTH: "เส้นใยแก้วนำแสง แบบช่องสัญญาณ (Bandwidth)",
  SITE: "สถานที่ติดตั้งอุปกรณ์ระบบสื่อสาร",
  CONDUIT: "ท่อร้อยสาย",
};
