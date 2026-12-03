import type { OrgUnit } from "@/generated/prisma/enums";
import { CATEGORIES_BY_UNIT, type NotifCategory } from "./categories";

/** หมวดที่เปิดรับ (ติ๊กใน form) → หมวดที่ปิดรับ; ค่าที่ไม่อยู่ในหมวดของหน่วยงานถูกทิ้ง */
export function mutedFromChecked(unit: OrgUnit, checked: string[]): NotifCategory[] {
  const on = new Set(checked);
  return CATEGORIES_BY_UNIT[unit].filter((c) => !on.has(c));
}
