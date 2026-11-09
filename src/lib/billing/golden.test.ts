/**
 * Golden tests — ระบบต้องคำนวณได้ตรงกับเอกสารสัญญาจริง (docs/REQUIREMENTS.md §6)
 */
import { describe, expect, it } from "vitest";
import { sum } from "./money";
import { guaranteeAmount, lineMonthlyCharge, phaseMonthlyCharge } from "./rules";
import { buildTimeline, catchUpBill, monthlySchedule, totalContractValue } from "./schedule";

const s = (v: { toFixed(n: number): string }) => v.toFixed(2);

describe("บ.2/2569 — ราชา โซล่าร์", () => {
  const lines = [
    { serviceType: "DARK_FIBER" as const, quantity: 2, distanceKm: "1.015" },
    { serviceType: "DARK_FIBER" as const, quantity: 4, distanceKm: "10.347" },
    { serviceType: "BANDWIDTH" as const, quantity: 4 },
    { serviceType: "BANDWIDTH" as const, quantity: 2 },
    { serviceType: "BANDWIDTH" as const, quantity: 2 },
    { serviceType: "SITE" as const, quantity: 1 },
    { serviceType: "SITE" as const, quantity: 2 },
  ];
  const { segments } = buildTimeline([
    { revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: "2025-10-01", effectiveEnd: "2028-12-31", monthlyTotal: "94219.80" }] },
  ]);

  it("ยอดแยกบริการ: DF 47,759.80 / BW 16,460 / สถานที่ 30,000", () => {
    const r = phaseMonthlyCharge(lines);
    const by = (t: string) => sum(r.lines.filter((_, i) => lines[i].serviceType === t).map((l) => l.amount));
    expect(s(by("DARK_FIBER"))).toBe("47759.80");
    expect(s(by("BANDWIDTH"))).toBe("16460.00");
    expect(s(by("SITE"))).toBe("30000.00");
    expect(s(r.adssAdjustment)).toBe("0.00"); // Σ core×km = 43.418 ≥ 30
  });

  it("รวม 94,219.80 ต่อเดือน", () => {
    expect(s(phaseMonthlyCharge(lines).total)).toBe("94219.80");
  });

  it("มูลค่าทั้งสัญญา 3,674,572.20 (39 เดือน)", () => {
    expect(monthlySchedule(segments)).toHaveLength(39);
    expect(s(totalContractValue(segments))).toBe("3674572.20");
  });

  it("e-LG 367,458.00", () => {
    expect(s(guaranteeAmount(totalContractValue(segments)))).toBe("367458.00");
  });

  it("บิลแรกเรียกเก็บย้อนหลัง ต.ค.–ธ.ค. 2568 = 282,659.40", () => {
    expect(s(catchUpBill(segments, "2025-10", "2025-12").total)).toBe("282659.40");
  });
});

describe("บ.7/2561 ครั้งที่ 1 — บ้านโป่ง ยูทิลิตี้", () => {
  // ครั้งที่ 0 ไม่มีวันที่ในเอกสาร — ใช้วันเริ่มสมมติเพื่อทดสอบการตัดช่วงเท่านั้น
  const rev0 = { revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: "2018-01-01", effectiveEnd: "2028-12-31", monthlyTotal: "163966" }] };
  const rev1 = { revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2025-10-06", effectiveEnd: "2028-12-31", monthlyTotal: "245116" }] };

  it("ยอดใหม่ 245,116 = DF 163,966 + BW 41,150 + สถานที่ 40,000", () => {
    expect(s(sum(["163966", "41150", "40000"]))).toBe("245116.00");
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 2, circuitCount: 10 }))).toBe("41150.00");
    expect(s(lineMonthlyCharge({ serviceType: "SITE", quantity: 4 }))).toBe("40000.00");
  });

  it("มูลค่าทั้งสัญญา (ตาม revision) 9,519,989.16 และ e-LG 951,999.00", () => {
    const { segments } = buildTimeline([rev1]);
    const total = totalContractValue(segments);
    expect(s(total)).toBe("9519989.16");
    expect(s(guaranteeAmount(total))).toBe("951999.00");
  });

  it("revision ใหม่ตัดช่วงของเดิมที่ 5 ต.ค. 2568", () => {
    const { segments } = buildTimeline([rev0, rev1]);
    expect(segments.map((x) => [x.revisionNo, x.start, x.end])).toEqual([
      [0, "2018-01-01", "2025-10-05"],
      [1, "2025-10-06", "2028-12-31"],
    ]);
    const oct = monthlySchedule(segments, { from: "2025-10", through: "2025-10" })[0];
    expect(oct.parts.map((p) => [p.days, s(p.amount)])).toEqual([
      [5, "26446.13"],
      [26, "205581.16"],
    ]);
    expect(oct.partial).toBe(false); // สองช่วงรวมกันเต็มเดือน
  });

  it("เรียกเก็บ ธ.ค. 2568 = 394,327.29 (ต.ค.–พ.ย. เรียกเก็บอัตราเดิมไปแล้ว)", () => {
    const { segments } = buildTimeline([rev0, rev1]);
    const bill = catchUpBill(segments, "2025-10", "2025-12", { "2025-10": 163966, "2025-11": 163966 });
    expect(bill.lines.map((l) => s(l.diff))).toEqual(["68061.29", "81150.00", "245116.00"]);
    expect(s(bill.total)).toBe("394327.29");
  });
});

describe("บ.23/2567 เปลี่ยนแปลงครั้งที่ 2 — ทรู อินเทอร์เน็ต", () => {
  const { segments } = buildTimeline([
    {
      revisionNo: 2,
      phases: [
        { phaseNo: 1, effectiveStart: "2025-02-19", effectiveEnd: "2026-09-30", monthlyTotal: "1197499.80" },
        { phaseNo: 2, effectiveStart: "2026-10-01", effectiveEnd: "2028-12-31", monthlyTotal: "1602449.80" },
      ],
    },
  ]);

  it("ระยะที่ 1 = DF 52,544.80 + Submarine 1,124,955 + สถานที่ 20,000", () => {
    expect(s(sum(["52544.80", "1124955", "20000"]))).toBe("1197499.80");
  });

  it("ระยะที่ 2 เพิ่ม Submarine 3 เส้นทาง = 404,950", () => {
    const added = [
      lineMonthlyCharge({ serviceType: "SUBMARINE", quantity: 1, distanceKm: "10.90" }), // ศรีราชา–สีชัง
      lineMonthlyCharge({ serviceType: "SUBMARINE", quantity: 1, distanceKm: "34.57" }), // คลองใหญ่–เกาะกูด
      lineMonthlyCharge({ serviceType: "SUBMARINE", quantity: 1, distanceKm: "16.83" }), // เกาะกูด–เกาะหมาก
    ];
    expect(added.map(s)).toEqual(["70850.00", "224705.00", "109395.00"]);
    expect(s(sum(added).plus("1197499.80"))).toBe("1602449.80");
  });

  it("เดือนแรก ก.พ. 2568 prorate 10/28 วัน และติดธงเดือนไม่เต็ม", () => {
    const feb = monthlySchedule(segments)[0];
    expect(feb.month).toBe("2025-02");
    expect(feb.partial).toBe(true);
    expect(s(feb.amount)).toBe("427678.50");
  });

  it("มูลค่าทั้งสัญญา 66,446,319.30 และ e-LG 6,644,632.00", () => {
    const total = totalContractValue(segments);
    expect(s(total)).toBe("66446319.30");
    expect(s(guaranteeAmount(total))).toBe("6644632.00");
  });
});

describe("buildTimeline", () => {
  it("ข้ามระยะที่ไม่มีวันที่และแจ้งเตือน", () => {
    const r = buildTimeline([{ revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: null, effectiveEnd: null, monthlyTotal: 1 }] }]);
    expect(r.segments).toHaveLength(0);
    expect(r.warnings[0]).toMatch(/ไม่มีวันเริ่ม/);
  });

  it("ปฏิเสธระยะซ้อนกันภายใน revision เดียว", () => {
    expect(() =>
      buildTimeline([
        {
          revisionNo: 0,
          phases: [
            { phaseNo: 1, effectiveStart: "2025-01-01", effectiveEnd: "2025-06-30", monthlyTotal: 1 },
            { phaseNo: 2, effectiveStart: "2025-06-01", effectiveEnd: "2025-12-31", monthlyTotal: 2 },
          ],
        },
      ]),
    ).toThrow(/ซ้อนกัน/);
  });
});
