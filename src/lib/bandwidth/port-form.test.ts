import { describe, expect, it } from "vitest";
import { initialContractId } from "./port-form";

const ks = [{ id: "k1" }, { id: "k2" }];

describe("initialContractId", () => {
  it("เพิ่มใหม่: สัญญาเดียวเลือกให้, หลายฉบับ/ไม่มี = ว่าง", () => {
    expect(initialContractId(null, [{ id: "k1" }])).toBe("k1");
    expect(initialContractId(null, ks)).toBe("");
    expect(initialContractId(null, [])).toBe("");
  });
  it("แก้ไข: ใช้สัญญาเดิมถ้ายังอยู่ในรายการ", () => {
    expect(initialContractId({ contractId: "k2" }, ks)).toBe("k2");
    expect(initialContractId({ contractId: null }, [{ id: "k1" }])).toBe("");
  });
  it("แก้ไข: สัญญาเดิมไม่อยู่ในรายการ (ยกเลิก/เลิกใช้เส้นทาง) หรือรายการว่าง = ว่าง", () => {
    expect(initialContractId({ contractId: "cancelled" }, ks)).toBe("");
    expect(initialContractId({ contractId: "cancelled" }, [])).toBe("");
  });
});
