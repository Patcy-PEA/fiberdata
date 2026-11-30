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

export function parseReservation(src: Source): Parsed<ReservationInput> {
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
  if (!reason) errors.reason = "ระบุเหตุผล";
  else if (reason.length > 500) errors.reason = "เหตุผลยาวเกิน 500 ตัวอักษร";

  if (Object.keys(errors).length || !orgKind) return { ok: false, errors };
  const customerId = orgKind === "EXTERNAL" ? orNull(text(src, "customerId")) : null;
  return { ok: true, data: { requesterName, phone, orgKind, orgName, customerId, reason } };
}
