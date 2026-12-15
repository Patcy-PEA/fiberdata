/**
 * สรุปมูลค่าทั้งสัญญาและหลักประกันของใบเสนอ (pure — ใช้ทั้งฟอร์มและหน้ารายละเอียด)
 * - สัญญาใหม่: ตารางรายเดือนจากระยะของใบเสนอ ถึงวันสิ้นสุดสัญญา
 * - แก้ไขสัญญาเดิม (ข้อตกลง/เอกสารแนบท้าย): ฉบับเดิมทั้งหมด + ฉบับใหม่ที่ตัดแทนตั้งแต่วันเริ่มของระยะแรก (กติกาเดียวกับ revision ของสัญญา)
 * หลักประกัน = 10% ของมูลค่าทั้งสัญญา ปัดขึ้นเป็นบาท (ตรงกับตัวอย่าง 447,031 บาทในหนังสือ มท.)
 */
import { buildTimeline, D, guaranteeAmount, totalContractValue, type RevisionInput } from "@/lib/billing";

export type GuaranteePhase = { start: string | null; end: string | null; monthlyTotal: string };

/** สัญญาเดิมที่ใบเสนอเสนอแก้ไข */
export type GuaranteeBase = {
  /** วันสิ้นสุดสัญญาปัจจุบัน (ใช้เมื่อระยะสุดท้ายของใบเสนอเป็น "เป็นต้นไป") */
  endDate: string | null;
  revisions: RevisionInput[];
  /** ยอดหลักประกันที่สัญญามีอยู่ */
  guaranteeAmount: string | null;
};

export type GuaranteeSummary =
  | { ok: true; totalValue: string; required: string; existing: string | null; diff: string | null }
  | { ok: false; reason: string };

export function summarizeGuarantee(input: { phases: GuaranteePhase[]; contractEnd: string | null; base: GuaranteeBase | null; nextRevisionNo: number }): GuaranteeSummary {
  const { phases, base } = input;
  if (!phases.length || phases.every((p) => D(p.monthlyTotal).lte(0))) return { ok: false, reason: "ยังไม่มีรายการค่าบริการ" };
  if (phases.some((p) => !p.start)) return { ok: false, reason: "ระบุวันที่เริ่มของระยะให้ครบเพื่อคำนวณ" };
  const fallbackEnd = base ? base.endDate : input.contractEnd;
  const last = phases.at(-1)!;
  if (!last.end && !fallbackEnd) return { ok: false, reason: base ? "สัญญาเดิมไม่มีวันสิ้นสุด — ระบุวันสิ้นสุดของระยะสุดท้าย" : "ระบุวันสิ้นสุดสัญญาเพื่อคำนวณ" };
  const quoted: RevisionInput = {
    revisionNo: input.nextRevisionNo,
    phases: phases.map((p, i) => ({ phaseNo: i + 1, effectiveStart: p.start, effectiveEnd: p.end ?? fallbackEnd, monthlyTotal: p.monthlyTotal })),
  };
  // ระยะที่เริ่มหลังวันสิ้นสุด (เช่น กดเพิ่มระยะขณะระยะก่อนหน้าครอบคลุมถึงสิ้นสัญญา) ให้ขึ้นเป็นคำแนะนำ ไม่ใช่ error ทั้งฟอร์ม
  const bad = quoted.phases.findIndex((p) => p.effectiveStart && p.effectiveEnd && p.effectiveStart > p.effectiveEnd);
  if (bad >= 0) return { ok: false, reason: `ระยะที่ ${bad + 1}: วันเริ่มอยู่หลังวันสิ้นสุด — ปรับวันสิ้นสุดของระยะก่อนหน้าให้ก่อนวันเริ่มของระยะนี้` };
  let segments;
  try {
    ({ segments } = buildTimeline(base ? [...base.revisions, quoted] : [quoted]));
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "คำนวณไม่ได้" };
  }
  const total = totalContractValue(segments);
  const required = guaranteeAmount(total);
  const existing = base?.guaranteeAmount ?? null;
  return {
    ok: true,
    totalValue: total.toFixed(2),
    required: required.toFixed(2),
    existing,
    diff: base && existing != null ? required.minus(D(existing)).toFixed(2) : base ? required.toFixed(2) : null,
  };
}
