/**
 * ตรวจและแปลงข้อมูลผู้ขอจอง core/port จากฟอร์ม (pure — มี unit test)
 */
import type { FieldErrors, Parsed } from "@/lib/sites/validate";

export type { FieldErrors, Parsed };

type Source = { get(name: string): unknown };

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const textBlock = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
};
const orNull = (s: string) => (s === "" ? null : s);

export type ReservationInput = {
  requesterName: string;
  phone: string | null;
  orgKind: "INTERNAL" | "EXTERNAL";
  orgName: string;
  customerId: string | null;
  reason: string;
};

/** เหตุผลที่ กบข. ไม่รับการจอง (บังคับ ≤ 500 ตัวอักษร) */
export function parseDecisionNote(src: Source): { ok: true; note: string } | { ok: false; errors: FieldErrors } {
  const note = textBlock(src, "note");
  if (!note) return { ok: false, errors: { note: "ระบุเหตุผลที่ไม่รับ" } };
  if (note.length > 500) return { ok: false, errors: { note: "เหตุผลยาวเกิน 500 ตัวอักษร" } };
  return { ok: true, note };
}

/** เหตุผลที่ยกเลิกการใช้งาน/การจอง core/port (บังคับ ≤ 500 ตัวอักษร) */
export function parseCancelUseReason(src: Source, what = "การใช้งาน"): { ok: true; note: string } | { ok: false; errors: FieldErrors } {
  const note = textBlock(src, "note");
  if (!note) return { ok: false, errors: { note: `ระบุเหตุผลที่ยกเลิก${what}` } };
  if (note.length > 500) return { ok: false, errors: { note: "เหตุผลยาวเกิน 500 ตัวอักษร" } };
  return { ok: true, note };
}

/** เหตุผลที่ใบนี้ไม่ต้องทำสัญญา (บังคับ ≤ 500 ตัวอักษร) */
export function parseNoContractReason(src: Source): { ok: true; note: string } | { ok: false; errors: FieldErrors } {
  const note = textBlock(src, "note");
  if (!note) return { ok: false, errors: { note: "ระบุเหตุผลที่ไม่ต้องทำสัญญา" } };
  if (note.length > 500) return { ok: false, errors: { note: "เหตุผลยาวเกิน 500 ตัวอักษร" } };
  return { ok: true, note };
}

/** observed = บันทึกว่าหน่วยงานใช้อยู่แล้ว: รายละเอียดที่พบเว้นว่างได้ */
export function parseReservation(src: Source, opts: { observed?: boolean } = {}): Parsed<ReservationInput> {
  const errors: FieldErrors = {};
  const requesterName = text(src, "requesterName");
  if (!requesterName) errors.requesterName = "ระบุชื่อผู้ขอจอง";
  else if (requesterName.length > 200) errors.requesterName = "ชื่อผู้ขอจองยาวเกิน 200 ตัวอักษร";

  const phone = orNull(text(src, "phone"));
  if (phone && !/^(?=.*\d)[0-9 +\-()]{1,30}$/.test(phone)) errors.phone = "เบอร์ติดต่อไม่ถูกต้อง";

  const orgKindRaw = text(src, "orgKind");
  const orgKind = orgKindRaw === "INTERNAL" || orgKindRaw === "EXTERNAL" ? orgKindRaw : null;
  if (!orgKind) errors.orgKind = "เลือกภายใน/ภายนอก";

  const orgName = text(src, "orgName");
  if (!orgName) errors.orgName = "ระบุชื่อหน่วยงาน";
  else if (orgName.length > 200) errors.orgName = "ชื่อหน่วยงานยาวเกิน 200 ตัวอักษร";

  const reason = textBlock(src, "reason");
  if (!reason && !opts.observed) errors.reason = "ระบุเหตุผล";
  else if (reason.length > 500) errors.reason = "เหตุผลยาวเกิน 500 ตัวอักษร";

  if (Object.keys(errors).length || !orgKind) return { ok: false, errors };
  const customerId = orgKind === "EXTERNAL" ? orNull(text(src, "customerId")) : null;
  return { ok: true, data: { requesterName, phone, orgKind, orgName, customerId, reason } };
}

/** วันที่พิมแบบ ว/ด/ปปปป พ.ศ. (เช่น 11/02/2569) → UTC เที่ยงคืน ค.ศ.; field = ชื่อช่องที่ใช้ผูก error */
function parseBeDate(src: Source, field: string, missing: string): { ok: true; date: Date } | { ok: false; errors: FieldErrors } {
  const v = text(src, field);
  if (!v) return { ok: false, errors: { [field]: missing } };
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (!m) return { ok: false, errors: { [field]: "รูปแบบไม่ถูกต้อง — พิมแบบ ว/ด/ปปปป เช่น 11/02/2569" } };
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]) - 543;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return { ok: false, errors: { [field]: "วันที่ไม่ถูกต้อง" } };
  return { ok: true, date };
}

/** วันที่เชื่อมต่อใช้งาน (แผนตอนยืนยันการจอง / วันที่เชื่อมต่อจริง) */
export function parseConnectDate(src: Source) {
  return parseBeDate(src, "connectDate", "ระบุวันที่เชื่อมต่อใช้งาน");
}

/** วันที่บริษัทเริ่มใช้งาน (บังคับตอนบันทึกว่าบริษัทใช้งานอยู่แล้ว) */
export function parseUsedSince(src: Source) {
  return parseBeDate(src, "usedSince", "ระบุวันที่ใช้งาน");
}

/** แผนเชื่อมต่อใช้งานตอนยืนยันการจอง — เว้นว่างได้ (ยังไม่ทราบแผน); ถ้ากรอกมาต้องถูกรูปแบบเหมือน parseConnectDate */
export function parseOptionalConnectDate(src: Source): { ok: true; date: Date | null } | { ok: false; errors: FieldErrors } {
  if (!text(src, "connectDate")) return { ok: true, date: null };
  return parseConnectDate(src);
}
