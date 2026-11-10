import { describe, expect, it } from "vitest";
import { contractNoKey, displayStatus, filterContracts, sortContracts, type ContractListItem } from "./compute";

describe("displayStatus", () => {
  const today = "2026-11-10";
  it("ใช้งาน เหลือ > 90 วัน → ACTIVE", () => {
    expect(displayStatus("ACTIVE", "2028-12-31", today)).toEqual({ displayStatus: "ACTIVE", daysLeft: 782 });
  });
  it("ใช้งาน เหลือ ≤ 90 วัน → EXPIRING (รวมวันสุดท้าย = 0 วัน)", () => {
    expect(displayStatus("ACTIVE", "2027-02-08", today)).toEqual({ displayStatus: "EXPIRING", daysLeft: 90 });
    expect(displayStatus("ACTIVE", "2026-11-10", today)).toEqual({ displayStatus: "EXPIRING", daysLeft: 0 });
  });
  it("ใช้งานแต่เลยวันสิ้นสุด → EXPIRED; ไม่มีวันสิ้นสุด → ACTIVE", () => {
    expect(displayStatus("ACTIVE", "2026-11-09", today).displayStatus).toBe("EXPIRED");
    expect(displayStatus("ACTIVE", null, today)).toEqual({ displayStatus: "ACTIVE", daysLeft: null });
  });
  it("ยกเลิก/หมดอายุ ใช้สถานะเดิม", () => {
    expect(displayStatus("CANCELLED", "2028-12-31", today).displayStatus).toBe("CANCELLED");
    expect(displayStatus("EXPIRED", "2020-01-01", today).displayStatus).toBe("EXPIRED");
  });
});

const item = (o: Partial<ContractListItem>): ContractListItem => ({
  id: "x",
  contractNo: "บ.1/2569",
  customerId: "c",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  status: "ACTIVE",
  displayStatus: "ACTIVE",
  daysLeft: null,
  startDate: null,
  endDate: null,
  revisionNo: 0,
  serviceTypes: [],
  regions: [],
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
    item({ id: "b", contractNo: "บ.23/2567", companyName: "บริษัท ทรู จำกัด", displayStatus: "EXPIRING", serviceTypes: ["SUBMARINE"] }),
    item({ id: "c", contractNo: "บ.7/2561", status: "CANCELLED", displayStatus: "CANCELLED" }),
  ];
  const ids = (q: Parameters<typeof filterContracts>[1]) => filterContracts(items, q).map((c) => c.id);

  it("ค้นเลขสัญญาโดยไม่สนจุด/ช่องว่าง และค้นชื่อบริษัท", () => {
    expect(ids({ q: "บ2/2569" })).toEqual(["a"]);
    expect(ids({ q: "23/25" })).toEqual(["b"]);
    expect(ids({ q: "ราชาโซล่าร์" })).toEqual(["a"]);
  });
  it("สถานะใช้งานรวมใกล้หมดอายุ; กรองใกล้หมดอายุ/ยกเลิกแยกได้", () => {
    expect(ids({ status: "ACTIVE" })).toEqual(["a", "b"]);
    expect(ids({ status: "EXPIRING" })).toEqual(["b"]);
    expect(ids({ status: "CANCELLED" })).toEqual(["c"]);
  });
  it("กรองเขตและประเภทบริการ", () => {
    expect(ids({ region: "กฟฉ.3" })).toEqual(["a"]);
    expect(ids({ service: "BANDWIDTH" })).toEqual(["a"]);
    expect(ids({ service: "SUBMARINE", status: "ACTIVE" })).toEqual(["b"]);
  });
});
