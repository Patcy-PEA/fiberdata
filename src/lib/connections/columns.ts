/** คอลัมน์ของตารางรายการใช้บริการในใบยืนยันการเชื่อมต่อ — แยกตามประเภทบริการ (pure; ใช้ทั้งหน้าจอและไฟล์ส่งออก) */
import type { CableType, QuantityUnit, ServiceType } from "@/generated/prisma/enums";

export type ColKey = "cableType" | "origin" | "destination" | "distanceKm" | "quantity" | "circuitCount" | "identifiers" | "note";
/** weight = สัดส่วนความกว้างในไฟล์ส่งออก */
export type Column = { key: ColKey; label: string; weight: number };

const route = (origin: string, destination: string): Column[] => [
  { key: "origin", label: origin, weight: 2.5 },
  { key: "destination", label: destination, weight: 2.5 },
];

export const SERVICE_COLUMNS: Record<ServiceType, Column[]> = {
  DARK_FIBER: [
    { key: "cableType", label: "ชนิดสาย", weight: 1.2 },
    ...route("ต้นทาง", "ปลายทาง"),
    { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 2.1 },
    { key: "quantity", label: "จำนวน (core)", weight: 1.8 },
    { key: "identifiers", label: "หมายเลข core", weight: 1.9 },
    { key: "note", label: "หมายเหตุ", weight: 1.6 },
  ],
  SUBMARINE: [
    { key: "cableType", label: "ชนิดสาย", weight: 1.2 },
    ...route("ต้นทาง", "ปลายทาง"),
    { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 2.1 },
    { key: "quantity", label: "จำนวน (core)", weight: 1.8 },
    { key: "identifiers", label: "หมายเลข core", weight: 1.9 },
    { key: "note", label: "หมายเหตุ", weight: 1.6 },
  ],
  OPGW: [
    { key: "cableType", label: "ชนิดสาย", weight: 1.2 },
    ...route("ต้นทาง", "ปลายทาง"),
    { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 2.1 },
    { key: "quantity", label: "จำนวน (core)", weight: 1.8 },
    { key: "identifiers", label: "หมายเลข core", weight: 1.9 },
    { key: "note", label: "หมายเหตุ", weight: 1.6 },
  ],
  WAVELENGTH: [...route("ต้นทาง", "ปลายทาง"), { key: "quantity", label: "จำนวน (ความยาวคลื่น)", weight: 2 }, { key: "identifiers", label: "หมายเลข / ความยาวคลื่น", weight: 2.5 }, { key: "note", label: "หมายเหตุ", weight: 1.6 }],
  BANDWIDTH: [
    ...route("ต้นทาง", "ปลายทาง"),
    { key: "quantity", label: "ความเร็ว (Mbps)", weight: 2 },
    { key: "circuitCount", label: "จำนวนวงจร", weight: 1.7 },
    { key: "identifiers", label: "อุปกรณ์ / หมายเลข port", weight: 2.6 },
    { key: "note", label: "หมายเหตุ", weight: 1.6 },
  ],
  SITE: [{ key: "origin", label: "สถานที่", weight: 4 }, { key: "quantity", label: "จำนวน (ตู้)", weight: 1.6 }, { key: "note", label: "รายละเอียดอุปกรณ์ / หมายเหตุ", weight: 4 }],
  CONDUIT: [...route("ต้นทาง", "ปลายทาง"), { key: "distanceKm", label: "ระยะทาง (กม.)", weight: 2.1 }, { key: "quantity", label: "จำนวน (ท่อย่อย)", weight: 1.6 }, { key: "note", label: "หมายเหตุ", weight: 2.5 }],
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

export const SERVICE_TITLE: Record<ServiceType, string> = {
  DARK_FIBER: "Dark Fiber",
  SUBMARINE: "Submarine",
  OPGW: "OPGW",
  WAVELENGTH: "Wavelength",
  BANDWIDTH: "Bandwidth",
  SITE: "พื้นที่ติดตั้งอุปกรณ์",
  CONDUIT: "ท่อร้อยสาย",
};
