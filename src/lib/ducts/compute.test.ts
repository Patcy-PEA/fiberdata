import { describe, expect, it } from "vitest";
import { countSubducts, ductRouteKey, findDuctRoute, planDucts, totalsOf, type ExistingBooking, type RouteListItem } from "./compute";

const bk = (id: string, routeId: string, subductId: string | null, key: string | null = null): ExistingBooking => ({ id, routeId, subductId, serviceLineItemId: key });

describe("ductRouteKey", () => {
  it("จุดเดียวไม่สนช่องว่าง/ตัวพิมพ์", () => expect(ductRouteKey("A ", null)).toBe(ductRouteKey(" a", null)));
  it("ต้น→ปลายไม่สนทิศทาง", () => expect(ductRouteKey("A", "B")).toBe(ductRouteKey("b", "a")));
  it("จุดเดียวไม่เท่ากับจุดที่มีปลายทาง", () => expect(ductRouteKey("A", null)).not.toBe(ductRouteKey("A", "B")));
  it("ปลายทางว่างล้วนถือเป็นจุดเดียว", () => expect(ductRouteKey("A", "  ")).toBe(ductRouteKey("A", null)));
});

describe("findDuctRoute", () => {
  const routes = [
    { id: "p", origin: "จุด ก", destination: null },
    { id: "r", origin: "จุด ก", destination: "จุด ข" },
  ];
  it("จับคู่จุดเดียวและต้น→ปลายแยกกัน", () => {
    expect(findDuctRoute(routes, " จุด ก ", null)?.id).toBe("p");
    expect(findDuctRoute(routes, "จุด ข", "จุด ก")?.id).toBe("r");
    expect(findDuctRoute(routes, "จุด ค", null)).toBeNull();
  });
});

describe("planDucts", () => {
  it("ไม่มีของเดิม → สร้างรอระบุตามจำนวน", () => {
    expect(planDucts([], [{ key: "L1", routeId: "R", count: 2 }])).toEqual({ relink: [], createPending: [{ routeId: "R", key: "L1", count: 2 }], removePending: [], releaseAssigned: [] });
  });
  it("ลด: เก็บที่ระบุแล้วไว้ ลบรอระบุก่อน", () => {
    const p = planDucts([bk("a", "R", "S1", "L1"), bk("p1", "R", null, "L1"), bk("p2", "R", null, "L1")], [{ key: "L2", routeId: "R", count: 1 }]);
    expect(p.relink).toEqual([{ id: "a", key: "L2" }]);
    expect([...p.removePending].sort()).toEqual(["p1", "p2"]);
    expect(p.releaseAssigned).toEqual([]);
    expect(p.createPending).toEqual([]);
  });
  it("ลดต่ำกว่าที่ระบุแล้ว → คืนท่อย่อยที่ระบุแล้วส่วนเกิน", () => {
    const p = planDucts([bk("a", "R", "S1", "L1"), bk("b", "R", "S2", "L1")], [{ key: "L1", routeId: "R", count: 1 }]);
    expect(p.relink).toEqual([]);
    expect(p.releaseAssigned).toHaveLength(1);
  });
  it("เพิ่ม: ของเดิมคงไว้ ที่ขาดเป็นรอระบุ", () => {
    const p = planDucts([bk("a", "R", "S1", "L1")], [{ key: "L1", routeId: "R", count: 3 }]);
    expect(p.createPending).toEqual([{ routeId: "R", key: "L1", count: 2 }]);
    expect(p.removePending).toEqual([]);
  });
  it("สองรายการบนจุดเดียวกัน แบ่งของเดิมตามลำดับ (ที่ระบุแล้วก่อน)", () => {
    const p = planDucts([bk("b", "R", null, "X"), bk("a", "R", "S1", "X")], [{ key: "L1", routeId: "R", count: 1 }, { key: "L2", routeId: "R", count: 1 }]);
    expect(p.relink).toEqual([{ id: "a", key: "L1" }, { id: "b", key: "L2" }]);
  });
  it("ต่างจุดไม่ปนกัน; จุดที่ไม่มี need แล้ว → คืนทั้งหมด", () => {
    const p = planDucts([bk("a", "R1", null, "L1"), bk("b", "R2", "S", "L2")], [{ key: "L1", routeId: "R1", count: 1 }]);
    expect(p.removePending).toEqual([]);
    expect(p.releaseAssigned).toEqual(["b"]);
  });
});

describe("countSubducts / totalsOf", () => {
  it("เช่า + คงเหลือ = ทั้งหมด และคงเหลือไม่ติดลบ", () => {
    expect(countSubducts(1, 2)).toEqual({ total: 3, rented: 2, free: 1 });
    expect(countSubducts(2, 0)).toEqual({ total: 6, rented: 0, free: 6 });
    expect(countSubducts(1, 9).free).toBe(0);
  });
  it("รวมรายการ", () => {
    const item = (km: string, mainDucts: number, rented: number): RouteListItem => ({
      id: "x", origin: "a", destination: null, distanceKm: km, region: null, province: null, mainDucts, subducts: countSubducts(mainDucts, rented),
    });
    const t = totalsOf([item("1.5", 1, 2), item("1.5", 2, 1)]);
    expect(t).toEqual({ routes: 2, distanceKm: 3, total: 9, rented: 3, free: 6 });
  });
});
