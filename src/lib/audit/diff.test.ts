import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { diffRows, snapshot, toJson } from "./diff";

describe("toJson", () => {
  it("Decimal เป็น string ไม่เสียความแม่นยำ, Date เป็น ISO, BigInt เป็น string", () => {
    expect(toJson(new Decimal("94219.80"))).toBe("94219.8");
    expect(toJson(new Date("2025-10-01T00:00:00.000Z"))).toBe("2025-10-01T00:00:00.000Z");
    expect(toJson(BigInt(12))).toBe("12");
    expect(toJson([1, null])).toEqual([1, null]);
  });
});

describe("snapshot", () => {
  it("ตัดฟิลด์ระบบและ relation ที่ include มา แต่เก็บ array ค่าปกติ", () => {
    const s = snapshot({
      id: "a",
      status: "FREE",
      coreNumbers: [4, 11],
      updatedAt: new Date(),
      segment: { id: "x", nodeA: "A" },
      lossRecords: [{ id: "l1" }],
      rate: new Decimal("1100"),
    });
    expect(s).toEqual({ id: "a", status: "FREE", coreNumbers: [4, 11], rate: "1100" });
  });
  it("null → null", () => expect(snapshot(null)).toBeNull());
});

describe("diffRows", () => {
  it("คืนเฉพาะฟิลด์ที่เปลี่ยน เรียงตามชื่อ", () => {
    expect(
      diffRows(
        { id: "a", status: "PENDING", coreNumber: null, note: "x" },
        { id: "a", status: "IN_USE", coreNumber: 5, note: "x" },
      ),
    ).toEqual([
      { field: "coreNumber", oldValue: null, newValue: 5 },
      { field: "status", oldValue: "PENDING", newValue: "IN_USE" },
    ]);
  });
  it("array เทียบตามค่า", () => {
    expect(diffRows({ c: [1, 2] }, { c: [1, 2] })).toEqual([]);
    expect(diffRows({ c: [1, 2] }, { c: [2, 1] })).toHaveLength(1);
  });
  it("create/delete ไม่มี diff รายฟิลด์", () => {
    expect(diffRows(null, { a: 1 })).toEqual([]);
  });
});
