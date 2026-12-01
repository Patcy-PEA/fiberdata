/** ป้ายภาษาไทยของ enum ฝั่งเส้นทาง Fiber (ใช้ได้ทั้ง server และ client) */
import type { CableType, CoreStatus } from "@/generated/prisma/enums";

export const CABLE_TYPES: { value: CableType; label: string }[] = [
  { value: "ADSS", label: "ADSS" },
  { value: "FIG8", label: "Fig-8" },
  { value: "OPGW", label: "OPGW" },
  { value: "SUBMARINE", label: "Submarine" },
];

/** ลำดับที่แสดงในคำอธิบายสี — "รอระบุ" แยกจาก "ว่าง" เสมอ (REQUIREMENTS §3) */
export const CORE_STATUSES: { value: CoreStatus; label: string }[] = [
  { value: "IN_USE", label: "ใช้งาน" },
  { value: "RESERVED", label: "จอง" },
  { value: "PEA_INTERNAL", label: "กฟภ. ใช้งาน" },
  { value: "FAULTY", label: "ชำรุด" },
  { value: "FREE", label: "ว่าง" },
  { value: "PENDING", label: "รอระบุ" },
];

/**
 * สถานะที่ กบท. กำหนดเองได้ราย core (REQUIREMENTS §2) — เฉพาะ core ที่ไม่ได้ผูกกับสัญญา
 * "ใช้งาน" ของสัญญาและ "รอระบุ" เกิดจากรายการบริการในสัญญา ไม่ได้ตั้งจากหน้านี้; "จอง" ทำผ่านการจองเท่านั้น
 * (core "จอง" แบบเดิมยังตั้งเป็นสถานะเหล่านี้ได้)
 */
export const SETTABLE_CORE_STATUSES: CoreStatus[] = ["FREE", "PEA_INTERNAL", "FAULTY"];

const toMap = <K extends string>(xs: { value: K; label: string }[]) => Object.fromEntries(xs.map((x) => [x.value, x.label])) as Record<K, string>;

export const CABLE_LABEL = toMap(CABLE_TYPES);
export const CORE_STATUS_LABEL = toMap(CORE_STATUSES);

/** ตัวกรอง "การใช้งาน" ของหน้ารายการ */
export const USAGE_FILTERS = [
  { value: "PENDING", label: "มี core รอระบุ" },
  { value: "IN_USE", label: "มี core ใช้งาน" },
  { value: "IDLE", label: "ยังไม่มีการใช้งาน" },
] as const;

export type UsageFilter = (typeof USAGE_FILTERS)[number]["value"];

/** ค่าตัวกรองชนิดสายสำหรับเส้นทางที่ยังไม่ระบุชนิดสาย */
export const CABLE_NONE = "NONE";
