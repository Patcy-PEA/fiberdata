/** ป้ายภาษาไทยของ enum ฝั่งคู่สัญญา (ใช้ได้ทั้ง server และ client) */
import type { ContactRole, CustomerGroup } from "@/generated/prisma/enums";
import type { DerivedStatus } from "./compute";

export const CUSTOMER_GROUPS: { value: CustomerGroup; label: string }[] = [
  { value: "ELECTRICITY_USER", label: "ผู้ใช้ไฟฟ้า" },
  { value: "PARALLEL_GENERATOR", label: "ผู้ใช้ไฟฟ้าขนานเครื่อง" },
  { value: "GOVERNMENT", label: "หน่วยงานภาครัฐ" },
  { value: "OPERATOR", label: "Operator" },
  { value: "SPP", label: "SPP" },
  { value: "VSPP", label: "VSPP" },
];

/** สถานะคู่สัญญา — คำนวณจากสัญญา (deriveStatus) */
export const CUSTOMER_STATUSES: { value: DerivedStatus; label: string }[] = [
  { value: "ACTIVE", label: "ใช้งาน" },
  { value: "INACTIVE", label: "ยกเลิกสัญญา" },
  { value: "NONE", label: "ยังไม่มีสัญญา" },
];

/** ลำดับตาม REQUIREMENTS §3 — ผู้ลงนาม/พยานเป็น role แยก */
export const CONTACT_ROLES: { value: ContactRole; label: string }[] = [
  { value: "COORDINATOR", label: "ติดต่อประสานงาน" },
  { value: "OPERATIONS", label: "ปฏิบัติการและบำรุงรักษา" },
  { value: "FINANCE", label: "การเงิน" },
  { value: "CONTRACT", label: "สัญญา" },
  { value: "SIGNATORY", label: "ผู้ลงนาม" },
  { value: "WITNESS", label: "พยาน" },
];

const toMap = <K extends string>(xs: { value: K; label: string }[]) =>
  Object.fromEntries(xs.map((x) => [x.value, x.label])) as Record<K, string>;

export const GROUP_LABEL = toMap(CUSTOMER_GROUPS);
export const STATUS_LABEL = toMap(CUSTOMER_STATUSES);
export const CONTACT_ROLE_LABEL = toMap(CONTACT_ROLES);

export const CONTRACT_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "ใช้งาน",
  CANCELLED: "ยกเลิก",
  EXPIRED: "หมดอายุ",
};
