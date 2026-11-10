import { describe, expect, it } from "vitest";
import { currentMonthly, deriveStatus, filterCustomers, type CustomerListItem } from "./compute";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
// บ.23/2567 ครั้งที่ 2: 2 ระยะ
const phases = [
  { phaseNo: 2, effectiveStart: d("2026-10-01"), effectiveEnd: d("2028-12-31"), monthlyTotal: "1602449.80" },
  { phaseNo: 1, effectiveStart: d("2025-02-19"), effectiveEnd: d("2026-09-30"), monthlyTotal: "1197499.80" },
];

describe("currentMonthly", () => {
  it("เลือกระยะที่ครอบวันนี้", () => {
    expect(currentMonthly(phases, "2026-09-30")).toBe("1197499.80");
    expect(currentMonthly(phases, "2026-10-01")).toBe("1602449.80");
  });
  it("ก่อนเริ่ม → ระยะแรก, หลังจบ → ระยะสุดท้าย, ไม่มีระยะ → null", () => {
    expect(currentMonthly(phases, "2024-01-01")).toBe("1197499.80");
    expect(currentMonthly(phases, "2030-01-01")).toBe("1602449.80");
    expect(currentMonthly([], "2026-01-01")).toBeNull();
  });
});

const item = (o: Partial<CustomerListItem>): CustomerListItem => ({
  id: "x",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  taxId: null,
  customerGroup: null,
  status: "ACTIVE",
  contactCount: 0,
  contractCount: 0,
  activeContractCount: 0,
  monthlyTotal: "0.00",
  regions: [],
  ...o,
});

describe("filterCustomers", () => {
  const xs = [
    item({ id: "a", companyName: "บริษัท ราชา โซล่าร์ จำกัด", regions: [{ code: "กฟฉ.3", office: "", index: 6 }] }),
    item({ id: "b", companyName: "บริษัท ทรู อินเทอร์เน็ต คอร์ปอเรชั่น จำกัด", customerGroup: "OPERATOR", taxId: "0105512345678" }),
    item({ id: "c", companyName: "บริษัท เลิกใช้ จำกัด", status: "INACTIVE" }),
  ];
  const ids = (q: Parameters<typeof filterCustomers>[1]) => filterCustomers(xs, q).map((x) => x.id);

  it("ค้นชื่อโดยไม่สนช่องว่าง และค้นเลขผู้เสียภาษีแบบมีขีด", () => {
    expect(ids({ q: "ราชาโซล่าร์" })).toEqual(["a"]);
    expect(ids({ q: "0-1055-12345" })).toEqual(["b"]);
    expect(ids({})).toEqual(["a", "b", "c"]);
  });
  it("กรองกลุ่ม เขต สถานะ", () => {
    expect(ids({ group: "OPERATOR" })).toEqual(["b"]);
    expect(ids({ region: "กฟฉ.3" })).toEqual(["a"]);
    expect(ids({ status: "INACTIVE" })).toEqual(["c"]);
  });
});

describe("deriveStatus", () => {
  it("มีสัญญาใช้งาน → ACTIVE", () => {
    expect(deriveStatus(["EXPIRED", "ACTIVE"])).toBe("ACTIVE");
  });
  it("มีสัญญาแต่ไม่มีฉบับใช้งาน → INACTIVE (ยกเลิกสัญญา)", () => {
    expect(deriveStatus(["CANCELLED", "EXPIRED"])).toBe("INACTIVE");
  });
  it("ยังไม่มีสัญญา → NONE", () => {
    expect(deriveStatus([])).toBe("NONE");
  });
});
