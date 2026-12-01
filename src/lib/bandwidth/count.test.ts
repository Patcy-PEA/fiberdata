import { describe, expect, it } from "vitest";
import { countPorts } from "./count";

type P = Parameters<typeof countPorts>[1][number];
const p = (o: Partial<P>): P => ({ status: "IN_USE", ownerType: "PEA", reservationId: null, contractId: null, ...o });

describe("countPorts", () => {
  it("port ที่จอง (มี reservationId ไม่มีสัญญา) นับเป็น reserved ไม่นับเป็น customer/pea/other", () => {
    const c = countPorts(48, [
      p({ ownerType: "CUSTOMER", reservationId: "r1" }),
      p({ ownerType: "PEA", reservationId: "r1" }),
      p({ ownerType: "OTHER", reservationId: "r2" }),
      p({ ownerType: "CUSTOMER", contractId: "k1" }),
      p({ ownerType: "PEA" }),
    ]);
    expect(c).toEqual({ total: 48, customer: 1, pea: 1, other: 0, reserved: 3, faulty: 0, free: 43 });
  });

  it("port ที่จองแล้วผูกสัญญา นับตามเจ้าของ; free ไม่ติดลบ", () => {
    expect(countPorts(2, [p({ ownerType: "CUSTOMER", reservationId: "r1", contractId: "k1" })])).toEqual({ total: 2, customer: 1, pea: 0, other: 0, reserved: 0, faulty: 0, free: 1 });
    expect(countPorts(1, [p({}), p({})]).free).toBe(0);
  });

  it("status FAULTY/RESERVED (ตั้งจากแผง port) นับเป็น faulty/reserved ไม่ว่ามีผู้ใช้หรือไม่", () => {
    const c = countPorts(10, [p({ status: "FAULTY", ownerType: null }), p({ status: "RESERVED", ownerType: null }), p({ status: "RESERVED", ownerType: null, reservationId: "r1" }), p({ ownerType: "CUSTOMER", contractId: "k1" })]);
    expect(c).toEqual({ total: 10, customer: 1, pea: 0, other: 0, reserved: 2, faulty: 1, free: 6 });
  });
});
