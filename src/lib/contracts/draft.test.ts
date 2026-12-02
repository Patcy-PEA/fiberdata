import { describe, expect, it } from "vitest";
import { phasesToDraft } from "./draft";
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
  sharedWith: [],
  fiberSegmentId: null,
  note: null,
  cores: { numbered: [], pending: 0 },
  ...o,
});

const rev = (lines: LineItemRow[]): RevisionRow => ({
  id: "r1",
  revisionNo: 0,
  revisionType: "ORIGINAL",
  signedDate: null,
  documentRefs: [],
  totalContractValue: null,
  guaranteeAmount: null,
  guarantees: [],
  note: null,
  sharedWith: [],
  phases: [{ id: "p1", phaseNo: 1, effectiveStart: "2026-10-01", effectiveEnd: "2029-09-30", monthlyTotal: "0", lineItems: lines }],
});

describe("phasesToDraft (ใช้ร่วมรายแถว)", () => {
  const partners = [{ id: "c2", companyName: "บริษัทตัวอย่าง ก" }];

  it("แถวใช้ร่วมที่ยอด = เต็ม ÷ n เติมบริษัทของแถว ไม่ถูกตรึงเป็นยอดกำหนดเอง", () => {
    const l = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "11000.00", sharedWith: partners })]))[0].lines[0];
    expect(l.sharedWith).toEqual(["c2"]);
    expect(l.monthlyAmount).toBe("");
  });

  it("n ต่างกันรายแถว: แต่ละแถวหารด้วย n ของตัวเอง", () => {
    const two = [...partners, { id: "c3", companyName: "บริษัทตัวอย่าง ข" }];
    const [a, b] = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "11000.00", sharedWith: partners }), li({ lineNo: 2, shareRatio: "0.333333", monthlyAmount: "7333.33", sharedWith: two })]))[0].lines;
    expect([a.sharedWith, a.monthlyAmount]).toEqual([["c2"], ""]);
    expect([b.sharedWith, b.monthlyAmount]).toEqual([["c2", "c3"], ""]);
  });

  it("ยอดที่ไม่ตรงสูตร (หลังหาร) คงไว้เป็นยอดกำหนดเอง", () => {
    const l = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "10000.00", sharedWith: partners })]))[0].lines[0];
    expect(l.monthlyAmount).toBe("10000.00");
  });

  it("ข้อมูลเก่า: มี shareRatio แต่ไม่มีบริษัทของแถว → ไม่ใช้ร่วม ตรึงยอดเดิม", () => {
    const l = phasesToDraft(rev([li({ shareRatio: "0.5", monthlyAmount: "11000.00" })]))[0].lines[0];
    expect(l.sharedWith).toEqual([]);
    expect(l.monthlyAmount).toBe("11000.00");
  });
});
