import { describe, expect, it } from "vitest";
import { countPorts } from "./count";

type P = Parameters<typeof countPorts>[1][number];
const pend = { confirmedAt: null };
const conf = { confirmedAt: new Date("2026-11-30T03:00:00Z") };
const p = (o: Partial<P>): P => ({ status: "IN_USE", ownerType: "PEA", contractId: null, reservation: null, ...o });

describe("countPorts", () => {
  it("port ของใบที่รอ กบข. ยืนยันจอง (ไม่มีสัญญา) นับเป็น reserved ไม่นับเป็น customer/pea/other", () => {
    const c = countPorts(48, [
      p({ ownerType: "CUSTOMER", reservation: pend }),
      p({ ownerType: "PEA", reservation: pend }),
      p({ ownerType: "OTHER", reservation: pend }),
      p({ ownerType: "CUSTOMER", contractId: "k1" }),
      p({ ownerType: "PEA" }),
    ]);
    expect(c).toEqual({ total: 48, customer: 1, pea: 1, other: 0, reserved: 3, faulty: 0, free: 43 });
  });

  it("port ของใบที่ยืนยันแล้ว (ยังไม่มีสัญญา) นับตามเจ้าของ ไม่ใช่ reserved", () => {
    const c = countPorts(8, [p({ ownerType: "CUSTOMER", reservation: conf }), p({ ownerType: "OTHER", reservation: conf })]);
    expect(c).toEqual({ total: 8, customer: 1, pea: 0, other: 1, reserved: 0, faulty: 0, free: 6 });
  });

  it("port ที่จองแล้วผูกสัญญา นับตามเจ้าของ; free ไม่ติดลบ", () => {
    expect(countPorts(2, [p({ ownerType: "CUSTOMER", reservation: pend, contractId: "k1" })])).toEqual({ total: 2, customer: 1, pea: 0, other: 0, reserved: 0, faulty: 0, free: 1 });
    expect(countPorts(1, [p({}), p({})]).free).toBe(0);
  });

  it("status FAULTY/RESERVED (ตั้งจากแผง port) นับเป็น faulty/reserved ไม่ว่ามีผู้ใช้หรือไม่", () => {
    const c = countPorts(10, [p({ status: "FAULTY", ownerType: null }), p({ status: "RESERVED", ownerType: null }), p({ status: "RESERVED", ownerType: null, reservation: pend }), p({ ownerType: "CUSTOMER", contractId: "k1" })]);
    expect(c).toEqual({ total: 10, customer: 1, pea: 0, other: 0, reserved: 2, faulty: 1, free: 6 });
  });
});
