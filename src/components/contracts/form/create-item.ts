/** regionId: เขตที่บันทึกไว้กับคู่สัญญา — ฟอร์มสัญญาใช้เติมช่องเขตให้อัตโนมัติ */
export type Customer = { id: string; companyName: string; regionId?: string | null };

/** รายการพิเศษท้ายลิสต์ "+ เพิ่มคู่สัญญาใหม่" — id นี้ไม่เคยถูกเลือกเป็นค่า มีไว้เรียก onCreate เท่านั้น */
export const CREATE_ID = "__create__";

const collapse = (s: string) => s.trim().replace(/\s+/g, " ");
const norm = (s: string) => collapse(s).toLowerCase();

/**
 * ใส่รายการ "เพิ่มคู่สัญญาใหม่" ท้ายลิสต์เสมอ (เมื่อเปิดใช้):
 * - พิมพ์ชื่อที่ยังไม่มี → ชื่อของรายการคือข้อความที่พิมพ์ (จึงผ่านตัวกรองของ Combobox และเติมชื่อให้ในแบบฟอร์มเพิ่ม)
 * - ยังไม่พิมพ์ หรือพิมพ์ตรงชื่อเดิมทุกตัว → รายการชื่อว่าง (เปิดแบบฟอร์มเพิ่มเปล่า)
 */
export function withCreateItem(customers: Customer[], typed: string, enabled: boolean): Customer[] {
  if (!enabled) return customers;
  const t = collapse(typed);
  const exists = customers.some((c) => norm(c.companyName) === norm(t));
  return [...customers, { id: CREATE_ID, companyName: t && !exists ? t : "" }];
}

export const createLabel = (typed: string) => (typed ? `+ เพิ่มคู่สัญญาใหม่: "${typed}"` : "+ เพิ่มคู่สัญญาใหม่");

/** รายการ "เพิ่มใหม่" ติดขอบล่างของลิสต์ ให้เห็นเสมอโดยไม่ต้องเลื่อน */
export const CREATE_ITEM_CLASS = "sticky -bottom-1.5 border-t border-divider bg-popover";
