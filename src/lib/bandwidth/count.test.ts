import { describe, expect, it } from "vitest";
import { countPorts } from "./count";

const pend = { confirmedAt: null };
const conf = { confirmedAt: new Date("2026-11-30T03:00:00Z") };

describe("countPorts", () => {
  it("port ของใบที่รอ กบข. ยืนยัน (ไม่มีสัญญา) นับเป็น reserved ไม่นับเป็น customer/pea/other", () => {
    const c = countPorts(48, [
      { ownerType: "CUSTOMER", reservation: pend, contractId: null },
      { ownerType: "PEA", reservation: pend, contractId: null },
      { ownerType: "OTHER", reservation: pend, contractId: null },
      { ownerType: "CUSTOMER", reservation: null, contractId: "k1" },
      { ownerType: "PEA", reservation: null, contractId: null },
    ]);
    expect(c).toEqual({ total: 48, customer: 1, pea: 1, other: 0, reserved: 3, free: 43 });
  });

  it("port ของใบที่ยืนยันแล้ว (ยังไม่มีสัญญา) นับตามเจ้าของ ไม่ใช่ reserved", () => {
    const c = countPorts(8, [
      { ownerType: "CUSTOMER", reservation: conf, contractId: null },
      { ownerType: "OTHER", reservation: conf, contractId: null },
    ]);
    expect(c).toEqual({ total: 8, customer: 1, pea: 0, other: 1, reserved: 0, free: 6 });
  });

  it("port ที่จองแล้วผูกสัญญา นับตามเจ้าของ; free ไม่ติดลบ", () => {
    expect(countPorts(2, [{ ownerType: "CUSTOMER", reservation: pend, contractId: "k1" }])).toEqual({ total: 2, customer: 1, pea: 0, other: 0, reserved: 0, free: 1 });
    const pea = { ownerType: "PEA" as const, reservation: null, contractId: null };
    expect(countPorts(1, [pea, pea]).free).toBe(0);
  });
});
