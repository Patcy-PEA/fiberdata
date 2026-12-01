import { describe, expect, it } from "vitest";
import type { CoreRow } from "@/lib/fiber/compute";
import { canReserve, planReserveCores, planReservePorts, portOwnerOf, reservationStatus } from "./compute";

const core = (n: number, p: Partial<CoreRow> = {}): CoreRow => ({ id: `c${n}`, coreNumber: n, status: "FREE", serviceLineItemId: null, ...p });
const rows = [core(1), core(2), core(3), core(4), core(5, { status: "RESERVED" }), core(6, { status: "IN_USE", serviceLineItemId: "li1" }), core(7, { serviceLineItemId: "li2" })];

describe("canReserve", () => {
  it("เฉพาะ KBT และ TECH", () => {
    expect(canReserve("KBT")).toBe(true);
    expect(canReserve("TECH")).toBe(true);
    expect(canReserve("EXEC")).toBe(false);
  });
});

describe("reservationStatus", () => {
  it("open>0 → OPEN; bound>0 → LINKED; ไม่งั้น CANCELLED", () => {
    expect(reservationStatus(1, 0)).toBe("OPEN");
    expect(reservationStatus(1, 2)).toBe("OPEN");
    expect(reservationStatus(0, 2)).toBe("LINKED");
    expect(reservationStatus(0, 0)).toBe("CANCELLED");
  });
  it("เคย LINKED แล้วสัญญาจบ (ไม่เหลือรายการ) → ยัง LINKED; ไม่เคยผูก → CANCELLED", () => {
    expect(reservationStatus(0, 0, "LINKED")).toBe("LINKED");
    expect(reservationStatus(0, 0, "OPEN")).toBe("CANCELLED");
    expect(reservationStatus(1, 0, "LINKED")).toBe("OPEN");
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
