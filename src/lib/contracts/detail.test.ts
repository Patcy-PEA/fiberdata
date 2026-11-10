import { describe, expect, it } from "vitest";
import { contractSchedule, guaranteeReference, monthsLabel } from "./detail";

const s = (m: { toFixed(n: number): string }) => m.toFixed(2);

describe("contractSchedule", () => {
  it("บ.2/2569: 94,219.80 × 39 เดือน = 3,674,572.20 จัดกลุ่มตามปี", () => {
    const out = contractSchedule([
      { revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: "2025-10-01", effectiveEnd: "2028-12-31", monthlyTotal: "94219.80" }] },
    ]);
    expect(out.months).toBe(39);
    expect(s(out.total)).toBe("3674572.20");
    expect(out.years.map((y) => [y.year, y.rows.length])).toEqual([
      [2025, 3],
      [2026, 12],
      [2027, 12],
      [2028, 12],
    ]);
    expect(s(out.years[0].total)).toBe("282659.40"); // บิลแรก ต.ค.–ธ.ค. 2568
  });

  it("บ.23/2567 ครั้งที่ 2: 2 ระยะ รวม 66,446,319.30 (เดือนแรกไม่เต็ม)", () => {
    const out = contractSchedule([
      {
        revisionNo: 2,
        phases: [
          { phaseNo: 1, effectiveStart: "2025-02-19", effectiveEnd: "2026-09-30", monthlyTotal: "1197499.80" },
          { phaseNo: 2, effectiveStart: "2026-10-01", effectiveEnd: "2028-12-31", monthlyTotal: "1602449.80" },
        ],
      },
    ]);
    expect(s(out.total)).toBe("66446319.30");
    expect(out.years[0].rows[0].partial).toBe(true);
    expect(out.warnings).toEqual([]);
  });

  it("ระยะไม่มีวันที่ → warning; ช่วงซ้อนกัน → warning แทน throw", () => {
    expect(contractSchedule([{ revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: null, effectiveEnd: null, monthlyTotal: "1" }] }]).warnings).toHaveLength(1);
    const bad = contractSchedule([
      {
        revisionNo: 0,
        phases: [
          { phaseNo: 1, effectiveStart: "2025-01-01", effectiveEnd: "2025-12-31", monthlyTotal: "1" },
          { phaseNo: 2, effectiveStart: "2025-06-01", effectiveEnd: "2026-12-31", monthlyTotal: "1" },
        ],
      },
    ]);
    expect(bad.months).toBe(0);
    expect(bad.warnings[0]).toMatch(/ซ้อน/);
  });
});

describe("guaranteeReference", () => {
  it("10% ปัดขึ้นเป็นบาทเต็ม ตรงกับ e-LG ในเอกสาร", () => {
    expect(s(guaranteeReference("3674572.20"))).toBe("367458.00");
    expect(s(guaranteeReference("9519989.16"))).toBe("951999.00");
    expect(s(guaranteeReference("66446319.30"))).toBe("6644632.00");
  });
});

describe("monthsLabel", () => {
  it("แปลงจำนวนเดือน", () => {
    expect(monthsLabel(39)).toBe("3 ปี 3 เดือน");
    expect(monthsLabel(24)).toBe("2 ปี");
    expect(monthsLabel(5)).toBe("5 เดือน");
  });
});
