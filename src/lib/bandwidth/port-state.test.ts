import { describe, expect, it } from "vitest";
import { portState } from "./port-state";

describe("portState", () => {
  it("ไม่มีแถว = ว่าง; ชำรุด/จอง ตาม status (ไม่สนผู้ใช้); นอกนั้นตามผู้ใช้งาน", () => {
    expect(portState(null)).toBe("FREE");
    expect(portState({ status: "FAULTY", ownerType: null })).toBe("FAULTY");
    expect(portState({ status: "RESERVED", ownerType: "CUSTOMER" })).toBe("RESERVED");
    expect(portState({ status: "IN_USE", ownerType: "PEA" })).toBe("PEA");
    expect(portState({ status: "IN_USE", ownerType: "CUSTOMER" })).toBe("CUSTOMER");
    expect(portState({ status: "IN_USE", ownerType: null })).toBe("OTHER");
  });
});
