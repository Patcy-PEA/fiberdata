/** ตรวจข้อมูลฟอร์มผู้ใช้งาน (pure — มี unit test) */
import type { OrgUnit, UserRole } from "@/generated/prisma/enums";
import type { FieldErrors, Parsed } from "@/lib/customers/validate";

export const ROLES: { value: UserRole; label: string }[] = [
  { value: "KBT", label: "กบท. (บริหารสัญญา)" },
  { value: "TECH", label: "กบข./กดส. (เทคนิค)" },
  { value: "EXEC", label: "ผู้บริหาร" },
];
export const UNITS: { value: OrgUnit; label: string }[] = [
  { value: "KBT", label: "กบท." },
  { value: "KBK", label: "กบข." },
  { value: "KDS", label: "กดส." },
  { value: "FINANCE", label: "กองการเงิน" },
  { value: "KPR", label: "กปร." },
];

export type UserInput = { displayName: string; email: string; role: UserRole; unit: OrgUnit; active: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (src: { get(n: string): unknown }, n: string) => {
  const v = src.get(n);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};

export function parseUser(src: { get(n: string): unknown }): Parsed<UserInput> {
  const errors: FieldErrors = {};
  const displayName = str(src, "displayName");
  if (!displayName) errors.displayName = "กรุณาระบุชื่อผู้ใช้งาน";
  else if (displayName.length > 200) errors.displayName = "ชื่อยาวเกิน 200 ตัวอักษร";
  const email = str(src, "email").toLowerCase();
  if (!email) errors.email = "กรุณาระบุอีเมล";
  else if (email.length > 200 || !EMAIL.test(email)) errors.email = "รูปแบบอีเมลไม่ถูกต้อง";
  const role = ROLES.find((r) => r.value === str(src, "role"))?.value;
  if (!role) errors.role = "กรุณาเลือกสิทธิ์";
  const unit = UNITS.find((u) => u.value === str(src, "unit"))?.value;
  if (!unit) errors.unit = "กรุณาเลือกหน่วยงาน";
  if (Object.keys(errors).length || !role || !unit) return { ok: false, errors };
  return { ok: true, data: { displayName, email, role, unit, active: src.get("active") === "on" } };
}
