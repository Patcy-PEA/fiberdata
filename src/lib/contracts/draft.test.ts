import { describe, expect, it } from "vitest";
import { phasesToDraft, sharedWithDraft } from "./draft";
import type { LineItemRow, RevisionRow } from "./load-detail";

const li = (o: Partial<LineItemRow>): LineItemRow => ({
  id: "l1",
  lineNo: 1,
  serviceType: "DARK_FIBER",
  cableType: "ADSS",
  origin: "จุดทดสอบ ก",
  destination: "จุดทดสอบ ข",
  quantity: "2",
  quantityUnit: "CORE",
  circuitCount: null,
  coreNumbers: [],
  distanceKm: "10",
  rate: "1100",
  monthlyAmount: "22000.00",
  shareRatio: null,
  fiberSegmentId: null,
  note: null,
  cores: { numbered: [], pending: 0 },
  ...o,
});

const rev = (lines: LineItemRow[], sharedWith: RevisionRow["sharedWith"]): RevisionRow => ({
  id: "r1",
  revisionNo: 0,
  revisionType: "ORIGINAL",
  signedDate: null,
  documentRefs: [],
  totalContractValue: null,
  guaranteeAmount: null,
  note: null,
  sharedWith,
  phases: [{ id: "p1", phaseNo: 1, effectiveStart: "2026-10-01", effectiveEnd: "2029-09-30", monthlyTotal: "0", lineItems: lines }],
});

describe("phasesToDraft (ใช้ร่วม)", () => {
  const partners = [{ id: "c2", companyName: "บริษัทตัวอย่าง" }];

  it("แถวใช้ร่วมที่ยอด = เต็ม ÷ n ไม่ถูกตรึงเป็นยอดกำหนดเอง", () => {
    const l = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "11000.00" })], partners))[0].lines[0];
    expect(l.shared).toBe(true);
    expect(l.monthlyAmount).toBe("");
  });

  it("ยอดที่ไม่ตรงสูตร (หลังหาร) คงไว้เป็นยอดกำหนดเอง", () => {
    const l = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "10000.00" })], partners))[0].lines[0];
    expect(l.monthlyAmount).toBe("10000.00");
  });

  it("sharedWithDraft คืน id ของกลุ่ม", () => {
    expect(sharedWithDraft(rev([], partners))).toEqual(["c2"]);
  });
});
