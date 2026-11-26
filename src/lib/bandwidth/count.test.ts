import { describe, expect, it } from "vitest";
import { countPorts } from "./count";

describe("countPorts", () => {
  it("port ที่จอง (มี reservationId ไม่มีสัญญา) นับเป็น reserved ไม่นับเป็น customer/pea/other", () => {
    const c = countPorts(48, [
      { ownerType: "CUSTOMER", reservationId: "r1", contractId: null },
      { ownerType: "PEA", reservationId: "r1", contractId: null },
      { ownerType: "OTHER", reservationId: "r2", contractId: null },
      { ownerType: "CUSTOMER", reservationId: null, contractId: "k1" },
      { ownerType: "PEA", reservationId: null, contractId: null },
    ]);
    expect(c).toEqual({ total: 48, customer: 1, pea: 1, other: 0, reserved: 3, free: 43 });
  });

  it("port ที่จองแล้วผูกสัญญา นับตามเจ้าของ; free ไม่ติดลบ", () => {
    expect(countPorts(2, [{ ownerType: "CUSTOMER", reservationId: "r1", contractId: "k1" }])).toEqual({ total: 2, customer: 1, pea: 0, other: 0, reserved: 0, free: 1 });
    const pea = { ownerType: "PEA" as const, reservationId: null, contractId: null };
    expect(countPorts(1, [pea, pea]).free).toBe(0);
  });
});
