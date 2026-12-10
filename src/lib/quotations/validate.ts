/**
 * ใบเสนอรายละเอียดค่าบริการ — ตรวจข้อมูลฟอร์ม (pure ใช้ได้ทั้ง client และ server)
 * รายการใช้กฎ/สูตรเดียวกับฟอร์มสัญญา (parseLine, computePhase) — ต่างกันที่วันที่ของระยะไม่บังคับ
 */
import type { RevisionType } from "@/generated/prisma/enums";
import { computePhase, parseDmyBE, parseLine, parseNum, toDmyBE, type FieldErrors, type ParsedLine, type PhaseDraft } from "@/lib/contracts/validate";

/** ระยะของฟอร์มใบเสนอ = ระยะของสัญญา + หมายเหตุใต้ตารางต่อประเภทบริการ (serviceType → ข้อความ) */
/** หมายเหตุตั้งต้นใต้ตารางทุกหมวด — ช่องหมายเหตุในฟอร์มเติมให้ก่อน แก้/ลบได้ */
export const VAT_NOTE = "ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม";

export type QuotationPhaseDraft = PhaseDraft & { sectionNotes?: Record<string, string> };

export type QuotationDraft = {
  customerId: string;
  letterNo: string;
  /** วว/ดด/ปปปป พ.ศ. */
  letterDate: string;
  enclosureNo: string;
  note: string;
  /** ORIGINAL = สัญญาใหม่ · AMENDMENT = ข้อตกลงแก้ไข · ATTACHMENT_CHANGE = เอกสารแนบท้าย */
  revisionType: RevisionType;
  /** สัญญาเดิมที่เสนอแก้ไข ("" เมื่อเป็นสัญญาใหม่) */
  baseContractId: string;
  /** วันสิ้นสุดสัญญา วว/ดด/ปปปป พ.ศ. (สัญญาใหม่ — ไม่บังคับ ใช้คำนวณหลักประกัน) */
  contractEnd: string;
  phases: QuotationPhaseDraft[];
};

export type ParsedQuotationLine = ParsedLine & { manualAmount: string | null };

export type ParsedQuotation = {
  customerId: string;
  letterNo: string | null;
  letterDate: string | null;
  enclosureNo: number;
  note: string | null;
  revisionType: RevisionType;
  baseContractId: string | null;
  contractEnd: string | null;
  phases: { phaseNo: number; effectiveStart: string | null; effectiveEnd: string | null; monthlyTotal: string; sectionNotes: Record<string, string>; lines: ParsedQuotationLine[] }[];
};

export const emptyQuotation = (customerId = ""): QuotationDraft => ({
  customerId,
  letterNo: "",
  letterDate: "",
  enclosureNo: "1",
  note: "",
  revisionType: "ORIGINAL",
  baseContractId: "",
  contractEnd: "",
  phases: [{ effectiveStart: "", effectiveEnd: "", lines: [], sectionNotes: {} }],
});

const txt = (s: string) => s.trim() || null;

export function parseQuotation(d: QuotationDraft): { ok: true; data: ParsedQuotation } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  if (!d.customerId.trim()) errors.customerId = "เลือกบริษัท";
  const letterDate = d.letterDate.trim() ? parseDmyBE(d.letterDate) : null;
  if (d.letterDate.trim() && !letterDate) errors.letterDate = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
  const enc = Number(d.enclosureNo.trim() || "1");
  if (!Number.isInteger(enc) || enc < 1 || enc > 99) errors.enclosureNo = "ใส่เลข 1–99";
  if (!d.phases.length) errors.phases = "ต้องมีอย่างน้อย 1 ระยะ";
  const isNew = d.revisionType === "ORIGINAL";
  if (!["ORIGINAL", "AMENDMENT", "ATTACHMENT_CHANGE"].includes(d.revisionType)) errors.revisionType = "เลือกประเภทเอกสาร";
  if (!isNew && !d.baseContractId.trim()) errors.baseContractId = "เลือกสัญญาที่จะแก้ไข";
  const contractEnd = isNew && d.contractEnd.trim() ? parseDmyBE(d.contractEnd) : null;
  if (isNew && d.contractEnd.trim() && !contractEnd) errors.contractEnd = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";

  const multi = d.phases.length > 1;
  const phases: ParsedQuotation["phases"] = [];
  let prevEnd: string | null = null;
  d.phases.forEach((p, pi) => {
    const path = `phases.${pi}`;
    const start = p.effectiveStart.trim() ? parseDmyBE(p.effectiveStart) : null;
    const end = p.effectiveEnd.trim() ? parseDmyBE(p.effectiveEnd) : null;
    if (p.effectiveStart.trim() && !start) errors[`${path}.effectiveStart`] = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
    if (p.effectiveEnd.trim() && !end) errors[`${path}.effectiveEnd`] = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
    // หลายระยะ: เอกสารเขียน "ระยะที่ n ตั้งแต่วันที่ ..." จึงต้องมีวันเริ่ม; วันสิ้นสุดว่างได้เฉพาะระยะสุดท้าย ("เป็นต้นไป")
    if (multi && !p.effectiveStart.trim()) errors[`${path}.effectiveStart`] = "ระบุวันเริ่มของระยะ";
    if (multi && pi < d.phases.length - 1 && !p.effectiveEnd.trim()) errors[`${path}.effectiveEnd`] = "ระบุวันสิ้นสุด (ว่างได้เฉพาะระยะสุดท้าย)";
    if (start && end && start > end) errors[`${path}.effectiveEnd`] = "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม";
    if (start && prevEnd && start <= prevEnd) errors[`${path}.effectiveStart`] = `ต้องเริ่มหลังระยะที่ ${pi} สิ้นสุด`;
    prevEnd = end;
    if (!p.lines.length) errors[`${path}.lines`] = "ต้องมีอย่างน้อย 1 รายการ";
    const lines = p.lines.map((l, li) => {
      const parsed = parseLine(l, li, `${path}.lines.${li}`, errors);
      return parsed && { ...parsed, manualAmount: parseNum(l.monthlyAmount) ? parsed.monthlyAmount : null };
    });
    // หมายเหตุใต้ตาราง: เก็บเฉพาะประเภทบริการที่ยังอยู่ในระยะนี้ — ไม่มีคีย์ = ใช้หมายเหตุตั้งต้น (VAT), "" = ผู้ใช้ลบทั้งหมด
    const sectionNotes: Record<string, string> = {};
    for (const l of p.lines) {
      const t = p.sectionNotes?.[l.serviceType]?.trim();
      if (t !== undefined) sectionNotes[l.serviceType] = t;
    }
    if (Object.values(sectionNotes).some((t) => t.length > 1000)) errors[`${path}.sectionNotes`] = "หมายเหตุยาวเกิน 1,000 ตัวอักษร";
    if (lines.every(Boolean))
      phases.push({ phaseNo: pi + 1, effectiveStart: start, effectiveEnd: end, monthlyTotal: computePhase(p.lines).total.toFixed(2), sectionNotes, lines: lines as ParsedQuotationLine[] });
  });

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { customerId: d.customerId.trim(), letterNo: txt(d.letterNo), letterDate, enclosureNo: enc, note: txt(d.note), revisionType: d.revisionType, baseContractId: isNew ? null : d.baseContractId.trim(), contractEnd, phases },
  };
}

/** วันถัดไปของวันที่ "วว/ดด/ปปปป" (พ.ศ.) — ใช้ตั้งวันเริ่มของระยะถัดไปให้ต่อจากวันสิ้นสุดของระยะก่อน; ว่าง/ไม่ถูกต้อง = "" */
export function nextDayDmy(s: string): string {
  const iso = s.trim() ? parseDmyBE(s) : null;
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return toDmyBE(new Date(Date.UTC(y, m - 1, d + 1)).toISOString());
}
