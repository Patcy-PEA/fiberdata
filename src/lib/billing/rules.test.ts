import { describe, expect, it } from "vitest";
import { addDays, daysInMonth, diffDays, monthsBetween } from "./dates";
import { formatBaht, round2 } from "./money";
import {
  darkFiberAdssCharge,
  equalShareRatio,
  guaranteeAmount,
  lateInterest,
  lineMonthlyCharge,
  paymentDueDate,
  phaseMonthlyCharge,
  prorate,
  splitEqually,
} from "./rules";

const s = (v: { toFixed(n: number): string }) => v.toFixed(2);

describe("lineMonthlyCharge", () => {
  it("Dark Fiber = core × km × 1,100", () => {
    expect(s(lineMonthlyCharge({ serviceType: "DARK_FIBER", quantity: 2, distanceKm: "1.015" }))).toBe("2233.00");
    expect(s(lineMonthlyCharge({ serviceType: "DARK_FIBER", quantity: 4, distanceKm: "10.347" }))).toBe("45526.80");
  });

  it("OPGW 2,000 / Submarine 6,500 / Wavelength 850 ต่อหน่วย/km", () => {
    expect(s(lineMonthlyCharge({ serviceType: "OPGW", quantity: 2, distanceKm: 5 }))).toBe("20000.00");
    expect(s(lineMonthlyCharge({ serviceType: "SUBMARINE", quantity: 1, distanceKm: "34.57" }))).toBe("224705.00");
    expect(s(lineMonthlyCharge({ serviceType: "WAVELENGTH", quantity: 1, distanceKm: 10 }))).toBe("8500.00");
  });

  it("Bandwidth = (Mbps ÷ 2) × 4,115 × วงจร", () => {
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 4 }))).toBe("8230.00");
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 2, circuitCount: 3 }))).toBe("12345.00");
    // บ.33/2560: 3 Mbps คิดตาม Mbps จริง = 1.5 × 4,115
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 3 }))).toBe("6172.50");
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 6 }))).toBe("12345.00");
  });

  it("สถานที่ = ตู้ × 10,000; ท่อ = km × 9,385 × ท่อย่อย", () => {
    expect(s(lineMonthlyCharge({ serviceType: "SITE", quantity: 2 }))).toBe("20000.00");
    expect(s(lineMonthlyCharge({ serviceType: "CONDUIT", quantity: 1, distanceKm: "2.5" }))).toBe("23462.50");
  });

  it("ใช้ shareRatio กับเส้นทางร่วม", () => {
    expect(s(lineMonthlyCharge({ serviceType: "CONDUIT", quantity: 1, distanceKm: 2, shareRatio: "0.5" }))).toBe("9385.00");
    // บ.7/2568 ใช้ร่วมกับ 2 บริษัท: DF 2 core × 1.097 km = 2,413.40 ÷ 2
    expect(s(lineMonthlyCharge({ serviceType: "DARK_FIBER", quantity: 2, distanceKm: "1.097", shareRatio: "0.5" }))).toBe("1206.70");
    expect(s(lineMonthlyCharge({ serviceType: "BANDWIDTH", quantity: 8, shareRatio: "0.5" }))).toBe("8230.00");
  });

  it("บริการที่คิดตามระยะต้องมี km", () => {
    expect(() => lineMonthlyCharge({ serviceType: "DARK_FIBER", quantity: 2 })).toThrow(/ระยะทาง/);
  });

  it("ใช้อัตราที่ส่งเข้ามาแทนค่าตั้งต้นได้", () => {
    expect(s(lineMonthlyCharge({ serviceType: "SITE", quantity: 1, rate: 12000 }))).toBe("12000.00");
  });
});

describe("darkFiberAdssCharge — ขั้นต่ำ/เพดาน", () => {
  it.each([
    // [Σ core×km, ผลลัพธ์]
    [20, "33000.00"], // ตัวอย่างในเอกสาร: 22,000 + 11,750 = 33,750 → 33,000
    [5, "17250.00"], // 5,500 + 11,750
    [10, "22750.00"], // 11,000 + 11,750
    [19, "32650.00"], // 20,900 + 11,750 ยังไม่ถึงเพดาน
    [29.99, "33000.00"], // ติดเพดาน
    [30, "33000.00"], // ไม่เข้าเงื่อนไข < 30 → base = 33,000 (ต่อเนื่อง)
    [43.418, "47759.80"], // บ.2/2569 ไม่เข้ากฎขั้นต่ำ
    [0, "0.00"],
  ])("Σ = %s → %s", (ck, expected) => {
    expect(s(darkFiberAdssCharge(ck))).toBe(expected);
  });
});

describe("phaseMonthlyCharge", () => {
  it("เพิ่มส่วนต่างขั้นต่ำ ADSS เมื่อ Σ core×km < 30", () => {
    const r = phaseMonthlyCharge([
      { serviceType: "DARK_FIBER", quantity: 2, distanceKm: 10 },
      { serviceType: "SITE", quantity: 1 },
    ]);
    expect(s(r.lines[0].amount)).toBe("22000.00");
    expect(s(r.adssAdjustment)).toBe("11000.00"); // 33,000 − 22,000
    expect(s(r.total)).toBe("43000.00");
  });

  it("Σ core×km คิดรวมทุกรายการ Dark Fiber ในระยะ ไม่ใช่รายเส้น", () => {
    const r = phaseMonthlyCharge([
      { serviceType: "DARK_FIBER", quantity: 2, distanceKm: 10 }, // 20
      { serviceType: "DARK_FIBER", quantity: 2, distanceKm: 6 }, // 12 → รวม 32 ≥ 30
    ]);
    expect(s(r.adssAdjustment)).toBe("0.00");
    expect(s(r.total)).toBe("35200.00");
  });

  it("OPGW / Submarine ไม่เข้ากฎขั้นต่ำ", () => {
    const r = phaseMonthlyCharge([{ serviceType: "OPGW", quantity: 1, distanceKm: 1 }]);
    expect(s(r.adssAdjustment)).toBe("0.00");
    expect(s(r.total)).toBe("2000.00");
  });
});

describe("prorate", () => {
  it("เดือนเต็มคืนยอดเต็มไม่ปัด", () => {
    expect(s(prorate("94219.80", 31, 31))).toBe("94219.80");
  });
  it("monthly × วันใช้งาน ÷ วันในเดือน ปัด 2 ตำแหน่ง", () => {
    expect(s(prorate(245116, 26, 31))).toBe("205581.16"); // บ.7/2561 เริ่ม 6 ต.ค. 2568
    expect(s(prorate("1197499.80", 10, 28))).toBe("427678.50"); // บ.23/2567 เริ่ม 19 ก.พ. 2568
    expect(s(prorate(81150, 26, 31))).toBe("68061.29");
  });
  it("ปีอธิกสุรทิน ก.พ. มี 29 วัน", () => {
    expect(daysInMonth("2028-02")).toBe(29);
    expect(s(prorate(29000, 10, daysInMonth("2028-02")))).toBe("10000.00");
  });
  it("ปัดครึ่งขึ้น", () => {
    expect(s(prorate(1, 1, 8))).toBe("0.13"); // 0.125 → 0.13
  });
  it("ปฏิเสธจำนวนวันเกินเดือน", () => {
    expect(() => prorate(100, 32, 31)).toThrow();
  });
});

describe("การชำระและดอกเบี้ย", () => {
  it("ครบกำหนด = วันรับใบแจ้งหนี้ + 45 วัน (ตั้งได้)", () => {
    expect(paymentDueDate("2026-01-10")).toBe("2026-02-24");
    expect(paymentDueDate("2026-01-10", 30)).toBe("2026-02-09");
  });
  it("ดอกเบี้ย 15% ต่อปี คิดรายวัน", () => {
    const r = lateInterest(100000, "2026-02-24", "2026-03-26");
    expect(r.daysLate).toBe(30);
    expect(s(r.interest)).toBe("1232.88"); // 100,000 × 0.15 × 30 / 365 = 1,232.876…
  });
  it("ชำระก่อน/ตรงวันครบกำหนดไม่มีดอกเบี้ย", () => {
    expect(lateInterest(100000, "2026-02-24", "2026-02-24").interest.toNumber()).toBe(0);
    expect(lateInterest(100000, "2026-02-24", "2026-02-01").daysLate).toBe(0);
  });
  it("ปรับอัตราและฐานวันได้", () => {
    expect(s(lateInterest(36600, "2028-01-01", "2028-01-11", { ratePa: "0.10", dayBasis: 366 }).interest)).toBe("100.00");
  });
});

describe("หลักประกัน 10% ปัดขึ้นบาทเต็ม", () => {
  it.each([
    ["3674572.20", "367458"],
    ["9519989.16", "951999"],
    ["66446319.30", "6644632"],
    ["1000000.00", "100000"],
  ])("%s → %s", (total, expected) => {
    expect(guaranteeAmount(total).toFixed(0)).toBe(expected);
  });
});

describe("เส้นทางร่วม", () => {
  it("สัดส่วนหารเท่ากัน", () => {
    expect(equalShareRatio(1).toFixed(6)).toBe("1.000000");
    expect(equalShareRatio(2).toFixed(6)).toBe("0.500000");
    expect(equalShareRatio(3).toFixed(6)).toBe("0.333333");
    expect(() => equalShareRatio(0)).toThrow();
  });
  it("หารยอดแล้วรวมกลับได้เท่าเดิม เศษสตางค์ให้รายแรก", () => {
    expect(splitEqually("100.00", 3).map(s)).toEqual(["33.34", "33.33", "33.33"]);
    expect(splitEqually("9385.00", 2).map(s)).toEqual(["4692.50", "4692.50"]);
    expect(splitEqually("0.02", 3).map(s)).toEqual(["0.01", "0.01", "0.00"]);
    const parts = splitEqually("224705.00", 3);
    expect(s(parts.reduce((a, b) => a.plus(b)))).toBe("224705.00");
  });
});

describe("helpers", () => {
  it("dates", () => {
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(diffDays("2025-10-06", "2025-10-31")).toBe(25);
    expect(monthsBetween("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("money", () => {
    expect(round2("0.005").toFixed(2)).toBe("0.01");
    expect(formatBaht("1602449.8")).toBe("1,602,449.80");
    // float จะได้ 0.30000000000000004 — Decimal ต้องได้ 0.3 พอดี
    expect(round2("0.1").plus("0.2").toString()).toBe("0.3");
  });
});
