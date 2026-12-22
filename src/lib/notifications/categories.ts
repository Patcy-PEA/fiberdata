/**
 * หมวดของการแจ้งเตือน (หน้ากระดิ่ง + หน้า /notifications) — pure ทดสอบได้
 * หมวดขึ้นกับ "ประเภท" ของเหตุการณ์ และหน่วยงานผู้รับ (เหตุการณ์เดียวกัน กบข. ต้องยืนยัน แต่ กบท. แค่รับทราบ)
 */
import type { OrgUnit } from "@/generated/prisma/enums";
import type { NotificationType } from "./rules";

export type NotifCategory = "TO_QUOTE" | "TO_LINK" | "TO_CONFIRM" | "RESERVATION" | "CHANGE" | "FAULT" | "CONTRACT" | "DOCUMENT" | "DUE" | "OTHER";

/** เก็บแจ้งเตือนย้อนหลัง (เดือน) — เกินนี้ไม่แสดงและถูกลบโดยงานประจำวัน */
export const RETENTION_MONTHS = 3;
/** จำนวนรายการในกระดิ่ง */
export const BELL_LIMIT = 10;

export const CATEGORY_LABEL: Record<NotifCategory, string> = {
  TO_QUOTE: "รอทำใบเสนอ",
  TO_LINK: "รอผูกสัญญา",
  TO_CONFIRM: "รอยืนยันการจอง",
  RESERVATION: "การจอง",
  CHANGE: "ข้อมูลเปลี่ยนแปลง",
  FAULT: "ชำรุด",
  CONTRACT: "สัญญา",
  DOCUMENT: "เอกสาร",
  DUE: "ครบกำหนด / ถึงรอบ",
  OTHER: "อื่น ๆ",
};

/** ปุ่มจัดการของหมวดที่ต้องทำต่อ */
export const CATEGORY_ACTION: Partial<Record<NotifCategory, string>> = {
  TO_QUOTE: "ทำใบเสนอ",
  TO_LINK: "ผูกสัญญา",
  TO_CONFIRM: "ยืนยันการจอง",
};

/** หมวดที่แสดงเป็นแท็บของแต่ละหน่วยงาน (เรียงตามความเร่งด่วน) — "อื่น ๆ" ต่อท้ายเมื่อมีรายการ */
export const CATEGORIES_BY_UNIT: Record<OrgUnit, NotifCategory[]> = {
  KBT: ["TO_QUOTE", "TO_LINK", "RESERVATION", "CHANGE", "DUE"],
  KBK: ["TO_CONFIRM", "FAULT", "CONTRACT", "DOCUMENT"],
  KDS: ["FAULT", "CONTRACT", "DOCUMENT"],
  KPR: ["CONTRACT"],
  FINANCE: [],
};

/** แจ้งเตือนเก่า (ก่อนมี payload.todo) — อนุมานจากข้อความเดิม */
function legacyTodo(type: string, unit: OrgUnit, text: string): boolean {
  if (type === "RESERVATION_CONFIRMED") return !/กฟภ\.\s?ใช้/.test(text); // ภายใน: "กฟภ. ใช้งาน" / ข้อความเก่ากว่า "กฟภ.ใช้เอง"
  if (type === "RESERVATION_CREATED") return unit === "KBK" ? /รอ.*ยืนยัน/.test(text) : text.includes("รอผูกสัญญา");
  return false;
}

export function categoryOf(type: string, unit: OrgUnit, payload: { todo?: unknown; text?: unknown } = {}): NotifCategory {
  const todo = typeof payload.todo === "boolean" ? payload.todo : legacyTodo(type, unit, typeof payload.text === "string" ? payload.text : "");
  switch (type as NotificationType) {
    case "RESERVATION_CREATED":
      // กบข. ต้องยืนยันใบที่ยังไม่ยืนยัน; กบท. ต้องผูกสัญญาใบที่พบว่าใช้งานอยู่แล้ว
      return todo ? (unit === "KBK" ? "TO_CONFIRM" : "TO_LINK") : "RESERVATION";
    case "RESERVATION_CONFIRMED":
      return todo ? "TO_LINK" : "RESERVATION";
    case "RESERVATION_REJECTED":
      return "RESERVATION";
    case "CONNECTION_SENT":
      return "TO_QUOTE";
    case "ASSET_CHANGED":
      return "CHANGE";
    case "FAULT":
      return "FAULT";
    case "CONTRACT_CREATED":
    case "CONTRACT_AMENDED":
    case "CONTRACT_CANCELLED":
      return "CONTRACT";
    case "DOCUMENT_ADDED":
      return "DOCUMENT";
    case "CONTRACT_EXPIRING":
    case "GUARANTEE_EXPIRING":
    case "OTDR_DUE":
      return "DUE";
    default:
      return "OTHER";
  }
}

/** แท็บของหน่วยงาน: หมวดประจำหน่วย + "อื่น ๆ" (ถ้ามีรายการ) */
export function tabsFor(unit: OrgUnit, present: Set<NotifCategory>): NotifCategory[] {
  const base = CATEGORIES_BY_UNIT[unit];
  return present.has("OTHER") && !base.includes("OTHER") ? [...base, "OTHER"] : base;
}

/** วันเริ่มต้นของช่วงเก็บย้อนหลัง */
export function retentionStart(now: Date): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - RETENTION_MONTHS);
  return d;
}
