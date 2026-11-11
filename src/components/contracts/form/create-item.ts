export type Customer = { id: string; companyName: string };

/** รายการพิเศษท้ายลิสต์ "+ เพิ่มคู่สัญญาใหม่" — id นี้ไม่เคยถูกเลือกเป็นค่า มีไว้เรียก onCreate เท่านั้น */
export const CREATE_ID = "__create__";

const collapse = (s: string) => s.trim().replace(/\s+/g, " ");
const norm = (s: string) => collapse(s).toLowerCase();

/** ใส่รายการ "เพิ่มใหม่" ท้ายลิสต์เมื่อพิมพ์อยู่และยังไม่มีชื่อที่ตรงทั้งหมด (ชื่อของมันคือข้อความที่พิมพ์ จึงผ่านตัวกรองของ Combobox เสมอ) */
export function withCreateItem(customers: Customer[], typed: string, enabled: boolean): Customer[] {
  const t = collapse(typed);
  if (!enabled || !t || customers.some((c) => norm(c.companyName) === norm(t))) return customers;
  return [...customers, { id: CREATE_ID, companyName: t }];
}

export const createLabel = (typed: string) => `+ เพิ่มคู่สัญญาใหม่: "${typed}"`;
