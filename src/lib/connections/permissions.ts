import type { UserRole } from "@/generated/prisma/enums";

/** กรอก/แก้/ส่งใบยืนยัน: กบท. และ กบข./กดส. (role TECH); ผู้บริหารดูอย่างเดียว */
export const canManageConnection = (u: { role: UserRole }) => u.role === "KBT" || u.role === "TECH";

/** "สร้างใบเสนอจากใบนี้" เป็นงานของ กบท. เท่านั้น (เหมือนการสร้างใบเสนอ) */
export const canMakeQuotation = (u: { role: UserRole }) => u.role === "KBT";
