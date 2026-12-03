import type { OrgUnit, UserRole } from "@/generated/prisma/enums";

export type CurrentUser = {
  id: string;
  displayName: string;
  unitName: string;
  initials: string;
  role: UserRole;
  /** หน่วยงานที่ใช้รับแจ้งเตือน */
  unit: OrgUnit;
};

/** ชื่อย่อหน่วยงาน (ใช้เป็นรูปโปรไฟล์เริ่มต้น) */
export const UNIT_ABBR: Partial<Record<OrgUnit, string>> = { KBT: "กบท.", KBK: "กบข.", KDS: "กดส." };
export const unitAbbr = (unit: OrgUnit) => UNIT_ABBR[unit] ?? unit;

export const ROLE_LABEL: Record<UserRole, string> = {
  KBT: "กบท. (บริหารสัญญา)",
  TECH: "กบข./กดส. (เทคนิค)",
  EXEC: "ผู้บริหาร",
};

/**
 * ตัวสลับ role สำหรับทดสอบฝั่ง กบข./กดส. ระหว่างพัฒนา: ตั้ง DEV_AS_ROLE=TECH ก่อนรัน dev server
 * ไม่ทำงานบน production เด็ดขาด
 * shortcut: dev-only role switch, remove when real auth lands
 */
export function devRoleOverride(env: { NODE_ENV?: string; DEV_AS_ROLE?: string }): UserRole | null {
  if (env.NODE_ENV === "production") return null;
  return env.DEV_AS_ROLE === "TECH" ? "TECH" : null;
}

/**
 * TODO(auth): ยังไม่มีระบบล็อกอิน — คืนผู้ใช้ตัวอย่างสิทธิ์ กบท. ไปก่อน (dev สลับเป็น กบข. ได้ด้วย DEV_AS_ROLE=TECH)
 * เมื่อทำ auth ให้แทนที่ฟังก์ชันนี้ด้วยการอ่าน session (ต้องอยู่ใน <Suspense> เพราะใช้ cookies)
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  if (devRoleOverride(process.env) === "TECH") {
    return { id: "demo-tech", displayName: "ผู้ใช้ตัวอย่าง (กบข.)", unitName: "กองบริหารระบบสื่อสาร (ตัวอย่าง)", initials: unitAbbr("KBK"), role: "TECH", unit: "KBK" };
  }
  return {
    id: "demo-kbt",
    displayName: "ผู้ใช้ตัวอย่าง",
    unitName: "กองธุรกิจบริหารสินทรัพย์",
    initials: unitAbbr("KBT"),
    role: "KBT",
    unit: "KBT",
  };
}
