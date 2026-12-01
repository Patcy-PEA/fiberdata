import { describe, expect, it } from "vitest";
import type { CoreRow } from "@/lib/fiber/compute";
import { canConfirm, canReserve, isHeldCore, isPendingCore, planReserveCores, planReservePorts, portOwnerOf, reservationStatus } from "./compute";

const core = (n: number, p: Partial<CoreRow> = {}): CoreRow => ({ id: `c${n}`, coreNumber: n, status: "FREE", serviceLineItemId: null, reservationId: null, ...p });
const rows = [core(1), core(2), core(3), core(4), core(5, { status: "RESERVED" }), core(6, { status: "IN_USE", serviceLineItemId: "li1" }), core(7, { serviceLineItemId: "li2" })];

describe("canReserve", () => {
  it("เฉพาะ KBT และ TECH", () => {
    expect(canReserve("KBT")).toBe(true);
    expect(canReserve("TECH")).toBe(true);
    expect(canReserve("EXEC")).toBe(false);
  });
});

describe("reservationStatus", () => {
  const st = (held: number, bound: number, confirmed: boolean, internal = false, current?: "OPEN" | "CONFIRMED" | "LINKED" | "CANCELLED") =>
    reservationStatus({ held, bound, confirmed, internal, current });
  it("ยังถือรายการ: รอยืนยัน → OPEN, ยืนยันแล้ว → CONFIRMED (รวมผูกบางส่วน)", () => {
    expect(st(2, 0, false)).toBe("OPEN");
    expect(st(2, 0, true)).toBe("CONFIRMED");
    expect(st(2, 1, true)).toBe("CONFIRMED");
  });
  it("ไม่เหลือรายการ: ผูกแล้ว/เคย LINKED → LINKED", () => {
    expect(st(0, 2, true)).toBe("LINKED");
    expect(st(0, 0, true, false, "LINKED")).toBe("LINKED");
  });
  it("ไม่เหลือรายการ: ภายในที่ยืนยันแล้ว → CONFIRMED ถาวร", () => {
    expect(st(0, 0, true, true)).toBe("CONFIRMED");
    expect(st(0, 0, true, true, "CONFIRMED")).toBe("CONFIRMED");
  });
  it("ไม่เหลือรายการ: ภายนอกที่ยืนยันแล้วถูกยกเลิก / ไม่เคยยืนยัน → CANCELLED", () => {
    expect(st(0, 0, true, false)).toBe("CANCELLED");
    expect(st(0, 0, false)).toBe("CANCELLED");
    expect(st(0, 0, false, true)).toBe("CANCELLED");
  });
});

describe("canConfirm", () => {
  it("เฉพาะ TECH", () => {
    expect(canConfirm("TECH")).toBe(true);
    expect(canConfirm("KBT")).toBe(false);
    expect(canConfirm("EXEC")).toBe(false);
  });
});

describe("isHeldCore / isPendingCore", () => {
  const c = (status: "RESERVED" | "IN_USE" | "PEA_INTERNAL" | "FREE", reservationId: string | null, serviceLineItemId: string | null = null) => ({ status, reservationId, serviceLineItemId });
  it("RESERVED + การจอง = รอยืนยันและถืออยู่", () => {
    expect(isPendingCore(c("RESERVED", "r1"))).toBe(true);
    expect(isHeldCore(c("RESERVED", "r1"))).toBe(true);
  });
  it("IN_USE ไม่มีสัญญา + การจอง = ถืออยู่ (ยืนยันแล้ว) ไม่ใช่รอยืนยัน", () => {
    expect(isHeldCore(c("IN_USE", "r1"))).toBe(true);
    expect(isPendingCore(c("IN_USE", "r1"))).toBe(false);
  });
  it("ผูกสัญญาแล้ว / จองแบบเดิม / กฟภ.ใช้เอง / ว่าง = ไม่ใช่ทั้งคู่", () => {
    for (const x of [c("IN_USE", "r1", "li1"), c("RESERVED", null), c("PEA_INTERNAL", null), c("FREE", null)]) {
      expect(isHeldCore(x)).toBe(false);
      expect(isPendingCore(x)).toBe(false);
    }
  });
});

describe("planReserveCores", () => {
  it("ว่างทั้งหมด → ids ตามเลขที่ขอ", () => {
    expect(planReserveCores(rows, [3, 1], 10)).toEqual({ ok: true, plan: { ids: ["c3", "c1"] } });
  });
  it("core RESERVED / ผูกสัญญา → ไม่ว่าง", () => {
    expect(planReserveCores(rows, [5], 10)).toEqual({ ok: false, error: "core 5 ไม่ว่าง" });
    expect(planReserveCores(rows, [1, 6], 10)).toEqual({ ok: false, error: "core 6 ไม่ว่าง" });
    expect(planReserveCores(rows, [7], 10)).toEqual({ ok: false, error: "core 7 ไม่ว่าง" });
  });
  it("core ที่ กบท. ตั้งเป็นกฟภ.ใช้เอง/ชำรุด (ไม่ผูกสัญญา ไม่ถูกใบจองถือ) → จองได้; ถ้ามี reservationId → ไม่ว่าง", () => {
    const r = [core(1, { status: "PEA_INTERNAL" }), core(2, { status: "FAULTY" }), core(3, { status: "FAULTY", reservationId: "r1" })];
    expect(planReserveCores(r, [1, 2], 10)).toEqual({ ok: true, plan: { ids: ["c1", "c2"] } });
    expect(planReserveCores(r, [3], 10)).toEqual({ ok: false, error: "core 3 ไม่ว่าง" });
  });
  it("เลข 0 / เกิน totalCores / ไม่เป็นจำนวนเต็ม → error ช่วง", () => {
    for (const n of [0, 11, 1.5]) expect(planReserveCores(rows, [n], 10)).toEqual({ ok: false, error: "เส้นทางนี้มี core 1–10" });
  });
  it("เลขซ้ำ / ว่าง → error", () => {
    expect(planReserveCores(rows, [1, 1], 10).ok).toBe(false);
    expect(planReserveCores(rows, [], 10).ok).toBe(false);
  });
  it("เลขที่ไม่มีแถว core → error", () => {
    expect(planReserveCores(rows, [9], 10)).toEqual({ ok: false, error: "ไม่พบ core 9 ในเส้นทางนี้" });
  });
});

describe("planReservePorts", () => {
  it("ว่าง → numbers", () => {
    expect(planReservePorts(8, [1, 2], [3, 4])).toEqual({ ok: true, plan: { numbers: [3, 4] } });
  });
  it("port ถูกใช้ → ไม่ว่าง", () => {
    expect(planReservePorts(8, [1, 2], [2])).toEqual({ ok: false, error: "port 2 ไม่ว่าง" });
  });
  it("เกินช่วง → error", () => {
    for (const n of [0, 9]) expect(planReservePorts(8, [], [n])).toEqual({ ok: false, error: "อุปกรณ์นี้มี port 1–8" });
  });
  it("ซ้ำ / ว่าง → error", () => {
    expect(planReservePorts(8, [], [3, 3]).ok).toBe(false);
    expect(planReservePorts(8, [], []).ok).toBe(false);
  });
});

describe("portOwnerOf", () => {
  const i = { requesterName: "ก", phone: null, reason: "x" };
  it("มี customerId → CUSTOMER", () => {
    expect(portOwnerOf({ ...i, orgKind: "EXTERNAL", orgName: "บ.", customerId: "c1" })).toEqual({ ownerType: "CUSTOMER", ownerCustomerId: "c1", ownerName: null });
  });
  it("INTERNAL ไม่มี customer → PEA", () => {
    expect(portOwnerOf({ ...i, orgKind: "INTERNAL", orgName: "กดส.", customerId: null })).toEqual({ ownerType: "PEA", ownerCustomerId: null, ownerName: "กดส." });
  });
  it("EXTERNAL ไม่มี customer → OTHER", () => {
    expect(portOwnerOf({ ...i, orgKind: "EXTERNAL", orgName: "บ.", customerId: null })).toEqual({ ownerType: "OTHER", ownerCustomerId: null, ownerName: "บ." });
  });
});
