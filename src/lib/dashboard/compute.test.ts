import { describe, expect, it } from "vitest";
import {
  aggregateRevenue,
  contractRevenueByMonth,
  groupTotals,
  isNearExpiry,
  pctChange,
  summarizeCores,
  totalOf,
  type ContractIn,
} from "./compute";
import { Money } from "@/lib/billing";

// สัญญาตัวอย่าง 3 ฉบับตาม seed (prisma/seed.ts)
const raja: ContractIn = {
  id: "raja",
  contractNo: "บ.2/2569",
  customerId: "c1",
  customerName: "ราชา โซล่าร์",
  customerGroup: null,
  status: "ACTIVE",
  signedDate: "2026-02-11",
  endDate: "2028-12-31",
  regionCodes: ["กฟฉ.3"],
  revisions: [
    {
      revisionNo: 0,
      phases: [
        {
          phaseNo: 1,
          effectiveStart: "2025-10-01",
          effectiveEnd: "2028-12-31",
          monthlyTotal: "94219.80",
          lines: [
            { serviceType: "DARK_FIBER", monthlyAmount: "47759.80" },
            { serviceType: "BANDWIDTH", monthlyAmount: "16460" },
            { serviceType: "SITE", monthlyAmount: "30000" },
          ],
        },
      ],
    },
  ],
};

const banpong: ContractIn = {
  id: "banpong",
  contractNo: "บ.7/2561",
  customerId: "c2",
  customerName: "บ้านโป่ง ยูทิลิตี้",
  customerGroup: null,
  status: "ACTIVE",
  signedDate: null,
  endDate: "2028-12-31",
  regionCodes: [],
  revisions: [
    { revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: null, effectiveEnd: null, monthlyTotal: "163966", lines: [{ serviceType: "DARK_FIBER", monthlyAmount: "163966" }] }] },
    {
      revisionNo: 1,
      phases: [
        {
          phaseNo: 1,
          effectiveStart: "2025-10-06",
          effectiveEnd: "2028-12-31",
          monthlyTotal: "245116",
          lines: [
            { serviceType: "DARK_FIBER", monthlyAmount: "163966" },
            { serviceType: "BANDWIDTH", monthlyAmount: "41150" },
            { serviceType: "SITE", monthlyAmount: "40000" },
          ],
        },
      ],
    },
  ],
};

const truec: ContractIn = {
  id: "true",
  contractNo: "บ.23/2567",
  customerId: "c3",
  customerName: "ทรู",
  customerGroup: "OPERATOR",
  status: "ACTIVE",
  signedDate: null,
  endDate: "2028-12-31",
  regionCodes: ["กฟก.2"],
  revisions: [
    {
      revisionNo: 2,
      phases: [
        {
          phaseNo: 1,
          effectiveStart: "2025-02-19",
          effectiveEnd: "2026-09-30",
          monthlyTotal: "1197499.80",
          lines: [
            { serviceType: "DARK_FIBER", monthlyAmount: "52544.80" },
            { serviceType: "SUBMARINE", monthlyAmount: "1124955" },
            { serviceType: "SITE", monthlyAmount: "20000" },
          ],
        },
        {
          phaseNo: 2,
          effectiveStart: "2026-10-01",
          effectiveEnd: "2028-12-31",
          monthlyTotal: "1602449.80",
          lines: [
            { serviceType: "DARK_FIBER", monthlyAmount: "52544.80" },
            { serviceType: "SUBMARINE", monthlyAmount: "1529905" },
            { serviceType: "SITE", monthlyAmount: "20000" },
          ],
        },
      ],
    },
  ],
};

const all = [raja, banpong, truec];
const per = new Map(all.map((c) => [c.id, contractRevenueByMonth(c, "2025-01", "2026-12").byMonth]));
const s = (m: Money) => m.toFixed(2);

describe("รายได้รายเดือน (ตามตารางค่าบริการ)", () => {
  it("ต.ค. 2568: ราชาเต็มเดือน + บ้านโป่ง prorate 26 วัน + ทรูระยะ 1", () => {
    const agg = aggregateRevenue(per, all.map((c) => c.id));
    expect(s(totalOf(agg.get("2025-10")))).toBe("1497300.76"); // 94,219.80 + 205,581.16 + 1,197,499.80
  });

  it("พ.ย. 2569 (ทรูระยะ 2) = 1,941,785.60", () => {
    const agg = aggregateRevenue(per, all.map((c) => c.id));
    expect(s(totalOf(agg.get("2026-11")))).toBe("1941785.60");
  });

  it("ก่อน ต.ค. 2568 มีเฉพาะทรู (ครั้งที่ 0 ของบ้านโป่งไม่มีวันที่ → ไม่นับ)", () => {
    const agg = aggregateRevenue(per, all.map((c) => c.id));
    expect(s(totalOf(agg.get("2025-09")))).toBe("1197499.80");
    expect(contractRevenueByMonth(banpong, "2025-01", "2025-12").warnings[0]).toMatch(/บ.7\/2561 ครั้งที่ 0/);
  });

  it("แยกกลุ่มบริการ: Submarine อยู่ในกลุ่ม Fiber optic", () => {
    const g = groupTotals(per.get("true")!.get("2026-11"));
    expect(s(g.fiber)).toBe("1582449.80");
    expect(s(g.site)).toBe("20000.00");
    expect(s(g.bw)).toBe("0.00");
  });

  it("กรองตามเขตด้วยชุดสัญญา", () => {
    const agg = aggregateRevenue(per, ["raja"]);
    expect(s(totalOf(agg.get("2026-11")))).toBe("94219.80");
  });
});

describe("summarizeCores", () => {
  it("รอระบุแยกจากว่าง และหักออกจาก core ว่าง", () => {
    const r = summarizeCores([
      { regionCode: "กฟฉ.3", totalCores: 24, counts: { FREE: 24, PENDING: 2 } },
      { regionCode: "กฟฉ.3", totalCores: 24, counts: { FREE: 20, IN_USE: 3, PEA_INTERNAL: 1, PENDING: 4 } },
    ]);
    expect(r).toEqual({ segments: 2, total: 48, inUse: 4, pending: 6, reserved: 0, faulty: 0, free: 38 });
  });
});

describe("helpers", () => {
  it("isNearExpiry ภายใน 90 วัน", () => {
    expect(isNearExpiry("2027-01-31", "2026-11-09")).toBe(true);
    expect(isNearExpiry("2028-12-31", "2026-11-09")).toBe(false);
    expect(isNearExpiry("2026-01-01", "2026-11-09")).toBe(false);
    expect(isNearExpiry(null, "2026-11-09")).toBe(false);
  });
  it("pctChange", () => {
    expect(pctChange(new Money(110), new Money(100))).toBeCloseTo(10);
    expect(pctChange(new Money(1), new Money(0))).toBeNull();
  });
});
