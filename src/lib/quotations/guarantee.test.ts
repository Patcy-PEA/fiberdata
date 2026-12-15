/** ตัวเลขจากหนังสือ มท. เสนอค่าบริการ บ.สยาม ไชน์นิ่ง เอ็นเนอร์ยี: ระยะ 1 = 194,011.60 (25–30 มิ.ย. 69), ระยะ 2 = 105,512.00 ถึง 31 ธ.ค. 72 → หลักประกัน 447,031 */
import { describe, expect, it } from "vitest";
import { summarizeGuarantee } from "./guarantee";

const phases = [
  { start: "2026-06-25", end: "2026-06-30", monthlyTotal: "194011.60" },
  { start: "2026-07-01", end: null, monthlyTotal: "105512.00" },
];

describe("summarizeGuarantee", () => {
  it("สัญญาใหม่: ตรงตัวอย่างในหนังสือ", () => {
    const r = summarizeGuarantee({ phases, contractEnd: "2029-12-31", base: null, nextRevisionNo: 1 });
    expect(r).toMatchObject({ ok: true, totalValue: "4470306.32", required: "447031.00", existing: null, diff: null });
  });

  it("สัญญาใหม่: ไม่ระบุวันสิ้นสุดและระยะสุดท้ายเป็นต้นไป → คำนวณไม่ได้", () => {
    const r = summarizeGuarantee({ phases, contractEnd: null, base: null, nextRevisionNo: 1 });
    expect(r).toEqual({ ok: false, reason: "ระบุวันสิ้นสุดสัญญาเพื่อคำนวณ" });
  });

  it("ระยะเดียวไม่มีวันเริ่ม → ขอให้ระบุวัน", () => {
    const r = summarizeGuarantee({ phases: [{ start: null, end: null, monthlyTotal: "1000" }], contractEnd: "2029-12-31", base: null, nextRevisionNo: 1 });
    expect(r.ok).toBe(false);
  });

  it("ยังไม่มีรายการ → ไม่คำนวณ", () => {
    expect(summarizeGuarantee({ phases: [{ start: "2026-01-01", end: null, monthlyTotal: "0" }], contractEnd: "2027-01-01", base: null, nextRevisionNo: 1 }).ok).toBe(false);
  });

  it("แก้ไขสัญญาเดิม: ฉบับใหม่ตัดแทนตั้งแต่วันเริ่ม ใช้วันสิ้นสุดของสัญญาเดิม และเทียบหลักประกันเดิม", () => {
    // เดิม 100,000/เดือน ตลอด ม.ค.–ธ.ค. 2570 (12 เดือน) → ฉบับใหม่ตั้งแต่ 1 ก.ค. 2570 = 150,000/เดือน (6 เดือน)
    const base = {
      endDate: "2027-12-31",
      revisions: [{ revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: "2027-01-01", effectiveEnd: "2027-12-31", monthlyTotal: "100000.00" }] }],
      guaranteeAmount: "120000.00",
    };
    const r = summarizeGuarantee({ phases: [{ start: "2027-07-01", end: null, monthlyTotal: "150000.00" }], contractEnd: null, base, nextRevisionNo: 1 });
    // 6 × 100,000 + 6 × 150,000 = 1,500,000 → 150,000
    expect(r).toEqual({ ok: true, totalValue: "1500000.00", required: "150000.00", existing: "120000.00", diff: "30000.00" });
  });
it("ระยะที่เริ่มหลังวันสิ้นสุดของสัญญา (กดเพิ่มระยะ) → ไม่โยน error ขอให้ระบุวัน", () => {
    const r = summarizeGuarantee({
      phases: [
        { start: "2026-06-25", end: "2031-12-31", monthlyTotal: "194011.60" },
        { start: "2032-01-01", end: null, monthlyTotal: "105512.00" },
      ],
      contractEnd: "2031-12-31",
      base: null,
      nextRevisionNo: 1,
    });
    expect(r.ok).toBe(false);
  });
});
