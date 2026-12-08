import { describe, expect, it } from "vitest";
import { routePairs, type PairPort } from "./pairs";

const pp = (id: string, siteId: string, portNo: number, pairKey: string | null = null): PairPort => ({ id, portNo, deviceId: `d-${siteId}`, deviceName: "OT Switch", siteId, siteName: siteId, pairKey, contractId: null, contractNo: null });

describe("routePairs", () => {
  it("คู่ที่ครบ: ต้นทางเป็น a เสมอ; port ที่ไม่มีคู่แยกตามปลาย", () => {
    const r = routePairs([pp("z1", "B", 3, "k1"), pp("a1", "A", 1, "k1"), pp("a2", "A", 2), pp("z2", "B", 4)], "A", "B");
    expect(r.pairs.map((p) => [p.a.id, p.z.id])).toEqual([["a1", "z1"]]);
    expect(r.openA.map((p) => p.id)).toEqual(["a2"]);
    expect(r.openZ.map((p) => p.id)).toEqual(["z2"]);
  });
  it("อีกปลายของคู่หายไป (pairKey เหลือตัวเดียว) → ยังไม่มีคู่", () => {
    const r = routePairs([pp("a1", "A", 1, "k1")], "A", "B");
    expect(r.pairs).toEqual([]);
    expect(r.openA.map((p) => p.id)).toEqual(["a1"]);
  });
  it("port ที่ไม่ได้อยู่ปลายใดไม่นับเป็นตัวเลือก", () => {
    const r = routePairs([pp("x", "X", 1)], "A", "B");
    expect([r.openA, r.openZ]).toEqual([[], []]);
  });
});
