import { describe, expect, it, vi } from "vitest";
import { buildBillingSheet, type SheetInput, type SheetResult } from "./billing-sheet";

vi.mock("server-only", () => ({}));
const { billingSheetPdf } = await import("./billing-sheet-pdf");

type Ok = Extract<SheetResult, { ok: true }>;
const ok = (r: SheetResult): Ok => {
  if (!r.ok) throw new Error(r.reason);
  return r;
};

// ข้อมูล golden เดียวกับ billing-sheet.test.ts (ระยอง 1 / ระยอง 5 / ยอดติดลบ)
const ORIGINAL: SheetInput = {
  revisionType: "ORIGINAL",
  phases: [{ start: "2026-03-23", end: "2029-12-31", monthlyTotal: "48845", byService: { DARK_FIBER: "24730", BANDWIDTH: "4115", SITE: "20000" } }],
  fallbackEnd: null,
  baseRevisions: null,
  billingStart: "2027-01",
  paidThrough: null,
};
const AMEND: SheetInput = {
  revisionType: "AMENDMENT",
  phases: [{ start: "2026-03-23", end: "2029-12-31", monthlyTotal: "36460", byService: { BANDWIDTH: "16460", SITE: "20000" } }],
  fallbackEnd: null,
  baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-03-23", effectiveEnd: "2029-12-31", monthlyTotal: "32345" }] }],
  billingStart: "2027-01",
  paidThrough: "2026-12",
};
const EXEMPT: SheetInput = {
  ...AMEND,
  phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "30000", byService: { SITE: "30000" } }],
  baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2026-12-31", monthlyTotal: "50000" }] }],
  billingStart: "2026-04",
  paidThrough: "2026-03",
};
const META = { companyName: "บริษัท ทดสอบ จำกัด", docLabel: "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ 1 ของสัญญา บ.1/2569" };

describe("ส่งออก PDF ตารางคำนวณค่าบริการ", () => {
  it.each([
    ["สัญญาใหม่", ORIGINAL],
    ["ข้อตกลงแก้ไข", AMEND],
    ["ยอดติดลบ (ยกเว้น)", EXEMPT],
  ] as [string, SheetInput][])("%s → ได้ไฟล์ PDF ที่ถูกต้อง", async (_n, input) => {
    const buf = await billingSheetPdf(META, ok(buildBillingSheet(input)));
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(buf.byteLength).toBeGreaterThan(5_000);
  });
});
