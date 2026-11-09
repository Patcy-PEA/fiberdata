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

export const ROLE_LABEL: Record<UserRole, string> = {
  KBT: "กบท. (บริหารสัญญา)",
  TECH: "กบข./กดส. (เทคนิค)",
  EXEC: "ผู้บริหาร",
};

/**
 * TODO(auth): ยังไม่มีระบบล็อกอิน — คืนผู้ใช้ตัวอย่างสิทธิ์ กบท. ไปก่อน
 * เมื่อทำ auth ให้แทนที่ฟังก์ชันนี้ด้วยการอ่าน session (ต้องอยู่ใน <Suspense> เพราะใช้ cookies)
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  return {
    id: "demo-kbt",
    displayName: "ผู้ใช้ตัวอย่าง",
    unitName: "กองธุรกิจบริหารสินทรัพย์",
    initials: "กบ",
    role: "KBT",
    unit: "KBT",
  };
}
