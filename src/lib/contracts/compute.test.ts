import { describe, expect, it } from "vitest";
import { contractNoKey, displayStatus, filterContracts, sortContracts, summarizeContracts, type ContractListItem } from "./compute";

describe("displayStatus", () => {
  it("สัญญาต่ออายุอัตโนมัติ — มีแค่ใช้งานกับยกเลิก (EXPIRED เดิมในฐานข้อมูลนับเป็นใช้งาน)", () => {
    expect(displayStatus("ACTIVE")).toBe("ACTIVE");
    expect(displayStatus("EXPIRED")).toBe("ACTIVE");
    expect(displayStatus("CANCELLED")).toBe("CANCELLED");
  });
});

const item = (o: Partial<ContractListItem>): ContractListItem => ({
  id: "x",
  contractNo: "บ.1/2569",
  customerId: "c",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  status: "ACTIVE",
  displayStatus: "ACTIVE",
  startDate: null,
  endDate: null,
  revisionNo: 0,
  serviceTypes: [],
  regions: [],
  phaseCount: 1,
  monthlyTotal: null,
  ...o,
});

describe("sortContracts", () => {
  it("ปีล่าสุดก่อน แล้วเลขที่มากก่อน", () => {
    expect(contractNoKey("บ.23/2567")).toEqual([2567, 23]);
    const out = sortContracts([item({ contractNo: "บ.7/2561" }), item({ contractNo: "บ.2/2569" }), item({ contractNo: "บ.23/2567" }), item({ contractNo: "บ.10/2569" })]);
    expect(out.map((c) => c.contractNo)).toEqual(["บ.10/2569", "บ.2/2569", "บ.23/2567", "บ.7/2561"]);
  });
});

describe("filterContracts", () => {
  const rg = { code: "กฟฉ.3", office: "นครราชสีมา", index: 6 };
  const items = [
    item({ id: "a", contractNo: "บ.2/2569", companyName: "บริษัท ราชา โซล่าร์ จำกัด", serviceTypes: ["DARK_FIBER", "BANDWIDTH"], regions: [rg] }),
    item({ id: "b", contractNo: "บ.23/2567", companyName: "บริษัท ทรู จำกัด", serviceTypes: ["SUBMARINE"] }),
    item({ id: "c", contractNo: "บ.7/2561", status: "CANCELLED", displayStatus: "CANCELLED" }),
  ];
  const ids = (q: Parameters<typeof filterContracts>[1]) => filterContracts(items, q).map((c) => c.id);

  it("ค้นเลขสัญญาโดยไม่สนจุด/ช่องว่าง และค้นชื่อบริษัท", () => {
    expect(ids({ q: "บ2/2569" })).toEqual(["a"]);
    expect(ids({ q: "23/25" })).toEqual(["b"]);
    expect(ids({ q: "ราชาโซล่าร์" })).toEqual(["a"]);
  });
  it("กรองสถานะใช้งาน / ยกเลิก", () => {
    expect(ids({ status: "ACTIVE" })).toEqual(["a", "b"]);
    expect(ids({ status: "CANCELLED" })).toEqual(["c"]);
  });
  it("กรองเขตและประเภทบริการ", () => {
    expect(ids({ region: "กฟฉ.3" })).toEqual(["a"]);
    expect(ids({ service: "BANDWIDTH" })).toEqual(["a"]);
    expect(ids({ service: "SUBMARINE", status: "ACTIVE" })).toEqual(["b"]);
  });
});

describe("summarizeContracts", () => {
  const r1 = { code: "กฟฉ.1", office: "ก", index: 4 };
  const r3 = { code: "กฟฉ.3", office: "ข", index: 6 };
  it("นับรวม + หาเขตที่สัญญาเยอะ/ค่าบริการสูงสุด (คร่อมเขต → นับเขตแรก, ไม่ใช้ float)", () => {
    const s = summarizeContracts([
      item({ regions: [r3], monthlyTotal: "0.10" }),
      item({ regions: [r3, r1], monthlyTotal: "0.20" }),
      item({ regions: [r1], monthlyTotal: "1000.00" }),
      item({ regions: [], monthlyTotal: "5.00" }),
      item({ regions: [r1], monthlyTotal: null }),
    ]);
    expect(s.count).toBe(5);
    expect(s.total).toBe("1005.3");
    expect(s.topByCount).toEqual({ region: r1, count: 2 });
    expect(s.topByValue).toEqual({ region: r1, total: "1000" });
  });
  it("เสมอกัน → เขตเลขน้อยกว่า; ไม่มีข้อมูล → null", () => {
    expect(summarizeContracts([item({ regions: [r3] }), item({ regions: [r1] })]).topByCount?.region.code).toBe("กฟฉ.1");
    const e = summarizeContracts([]);
    expect(e).toEqual({ count: 0, topByCount: null, topByValue: null, total: "0" });
  });
});
