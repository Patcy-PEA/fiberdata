/**
 * ตรวจและแปลงข้อมูลจากฟอร์มบริษัท/ผู้ประสานงาน (pure — มี unit test)
 * ค่าว่างแปลงเป็น null เพื่อเก็บลงฟิลด์ optional
 */
import type { ContactRole, CustomerGroup } from "@/generated/prisma/enums";
import { CONTACT_ROLES, CUSTOMER_GROUPS } from "./labels";

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

export type CustomerInput = {
  companyName: string;
  taxId: string | null;
  customerGroup: CustomerGroup | null;
  address: string | null;
  /** เขต/จังหวัดของบริษัท (ไม่บังคับ หลายค่าได้) — action ตรวจว่ามีอยู่จริงในฐานข้อมูล; สถานะไม่อยู่ในฟอร์ม เพราะคำนวณจากสัญญา */
  regionIds: string[];
  provinceIds: string[];
};

export type ContactInput = {
  name: string;
  role: ContactRole;
  phone: string | null;
  email: string | null;
};

type Source = { get(name: string): unknown; getAll?(name: string): unknown[] };

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const textBlock = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim() : "";
};
/** ค่าซ้ำหลายตัวของช่องเดียว (FormData.getAll) ตัดค่าว่าง/ซ้ำ; Source ที่ไม่มี getAll ใช้ค่าเดียว */
const texts = (src: Source, name: string): string[] => {
  const all = src.getAll ? src.getAll(name) : [src.get(name)];
  return [...new Set(all.flatMap((v) => (typeof v === "string" && v.trim() ? [v.trim()] : [])))];
};
const orNull = (s: string) => (s === "" ? null : s);
const oneOf = <K extends string>(xs: { value: K }[], v: string): K | undefined => xs.find((x) => x.value === v)?.value;

/** เลขประจำตัวผู้เสียภาษี 13 หลัก — รับแบบมีขีด/ช่องว่าง แล้วเก็บเฉพาะตัวเลข */
export function normalizeTaxId(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, "");
  return /^\d{13}$/.test(digits) ? digits : null;
}

/** แสดงเลขผู้เสียภาษีเป็นกลุ่ม 0-1055-12345-67-8 */
export function formatTaxId(taxId: string | null | undefined): string {
  if (!taxId) return "—";
  if (!/^\d{13}$/.test(taxId)) return taxId;
  return `${taxId[0]}-${taxId.slice(1, 5)}-${taxId.slice(5, 10)}-${taxId.slice(10, 12)}-${taxId[12]}`;
}

export function parseCustomer(src: Source): Parsed<CustomerInput> {
  const errors: FieldErrors = {};

  const companyName = text(src, "companyName");
  if (!companyName) errors.companyName = "กรุณาระบุชื่อบริษัท";
  else if (companyName.length > 200) errors.companyName = "ชื่อบริษัทยาวเกิน 200 ตัวอักษร";

  const taxRaw = text(src, "taxId");
  const taxId = taxRaw ? normalizeTaxId(taxRaw) : null;
  if (taxRaw && !taxId) errors.taxId = "เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก";

  const groupRaw = text(src, "customerGroup");
  const customerGroup = groupRaw ? oneOf(CUSTOMER_GROUPS, groupRaw) ?? null : null;
  if (groupRaw && !customerGroup) errors.customerGroup = "กลุ่มบริษัทไม่ถูกต้อง";

  const address = orNull(textBlock(src, "address"));
  if (address && address.length > 1000) errors.address = "ที่อยู่ยาวเกิน 1,000 ตัวอักษร";

  const regionIds = texts(src, "regionIds");
  const provinceIds = texts(src, "provinceIds");

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { companyName, taxId, customerGroup, address, regionIds, provinceIds } };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\-\s,#ต่อ.]{3,60}$/;

export function parseContact(src: Source): Parsed<ContactInput> {
  const errors: FieldErrors = {};

  const name = text(src, "name");
  if (!name) errors.name = "กรุณาระบุชื่อผู้ประสานงาน";
  else if (name.length > 200) errors.name = "ชื่อยาวเกิน 200 ตัวอักษร";

  const role = oneOf(CONTACT_ROLES, text(src, "role"));
  if (!role) errors.role = "กรุณาเลือกบทบาท";

  const phone = orNull(text(src, "phone"));
  if (phone && !PHONE.test(phone)) errors.phone = "รูปแบบเบอร์โทรไม่ถูกต้อง";

  const email = orNull(text(src, "email").toLowerCase());
  if (email && !EMAIL.test(email)) errors.email = "รูปแบบอีเมลไม่ถูกต้อง";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { name, role: role!, phone, email } };
}
