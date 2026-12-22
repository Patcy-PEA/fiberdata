import { describe, expect, it } from "vitest";
import { bulkPickable, portState } from "./port-state";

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

describe("bulkPickable", () => {
  const row = (o: Partial<{ status: "IN_USE" | "FAULTY" | "RESERVED"; routeId: string | null; contractId: string | null; reservation: { confirmedAt: Date | null } | null }> = {}) => ({ status: "IN_USE" as const, routeId: "r1", contractId: null, reservation: null, ...o });

  it("ว่าง/ชำรุด/ป้ายจองเดิม เลือกได้ (ไม่สนเส้นทาง)", () => {
    expect(bulkPickable(null, "r1", true)).toBe(true);
    expect(bulkPickable(row({ status: "FAULTY", routeId: "r2" }), "r1", true)).toBe(true);
    expect(bulkPickable(row({ status: "RESERVED", routeId: null }), "r1", true)).toBe(true);
  });

  it("port ของเส้นทางนี้ที่ไม่ผูกสัญญาเลือกได้; เส้นทางอื่น/ไม่มีเส้นทาง/ผูกสัญญา/อยู่ในการจอง เลือกไม่ได้", () => {
    expect(bulkPickable(row(), "r1", true)).toBe(true);
    expect(bulkPickable(row({ routeId: "r2" }), "r1", true)).toBe(false);
    expect(bulkPickable(row({ routeId: null }), "r1", true)).toBe(false);
    expect(bulkPickable(row({ contractId: "k1" }), "r1", true)).toBe(false);
    expect(bulkPickable(row({ reservation: { confirmedAt: null } }), "r1", true)).toBe(false);
  });

  it("ไม่มีสิทธิ์แก้ไข หรือ port อยู่ในใบจอง (held) เลือกไม่ได้", () => {
    expect(bulkPickable(null, "r1", false)).toBe(false);
    expect(bulkPickable(null, "r1", true, true)).toBe(false);
  });
});
