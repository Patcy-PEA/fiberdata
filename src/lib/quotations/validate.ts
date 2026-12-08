/**
 * ใบเสนอรายละเอียดค่าบริการ — ตรวจข้อมูลฟอร์ม (pure ใช้ได้ทั้ง client และ server)
 * รายการใช้กฎ/สูตรเดียวกับฟอร์มสัญญา (parseLine, computePhase) — ต่างกันที่วันที่ของระยะไม่บังคับ
 */
import { computePhase, parseDmyBE, parseLine, parseNum, type FieldErrors, type ParsedLine, type PhaseDraft } from "@/lib/contracts/validate";

export type QuotationDraft = {
  customerId: string;
  letterNo: string;
  /** วว/ดด/ปปปป พ.ศ. */
  letterDate: string;
  enclosureNo: string;
  note: string;
  phases: PhaseDraft[];
};

export type ParsedQuotationLine = ParsedLine & { manualAmount: string | null };

export type ParsedQuotation = {
  customerId: string;
  letterNo: string | null;
  letterDate: string | null;
  enclosureNo: number;
  note: string | null;
  phases: { phaseNo: number; effectiveStart: string | null; effectiveEnd: string | null; monthlyTotal: string; lines: ParsedQuotationLine[] }[];
};

export const emptyQuotation = (customerId = ""): QuotationDraft => ({
  customerId,
  letterNo: "",
  letterDate: "",
  enclosureNo: "1",
  note: "",
  phases: [{ effectiveStart: "", effectiveEnd: "", lines: [] }],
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
    if (lines.every(Boolean))
      phases.push({ phaseNo: pi + 1, effectiveStart: start, effectiveEnd: end, monthlyTotal: computePhase(p.lines).total.toFixed(2), lines: lines as ParsedQuotationLine[] });
  });

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { customerId: d.customerId.trim(), letterNo: txt(d.letterNo), letterDate, enclosureNo: enc, note: txt(d.note), phases },
  };
}
