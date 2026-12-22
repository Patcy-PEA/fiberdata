import { describe, expect, it } from "vitest";
import { diffServices, type DiffLine } from "./diff";

const L = (serviceType: string, origin: string, destination: string, quantity: string, amount: string): DiffLine => ({ serviceType, origin, destination, quantity, amount });

describe("diffServices", () => {
  it("แยกเพิ่ม/ยกเลิก/เปลี่ยน/เหมือนเดิม และรวมยอด", () => {
    const before = [L("DARK_FIBER", "A", "B", "2", "1000"), L("DARK_FIBER", "C", "D", "1", "500"), L("SITE", "สฟฟ.X", "", "1", "300")];
    const after = [L("DARK_FIBER", " a ", "B", "4", "2000"), L("SITE", "สฟฟ.X", "", "1", "300"), L("BANDWIDTH", "E", "F", "1", "700")];
    const d = diffServices(before, after);
    expect(d.changed).toEqual([{ before: before[0], after: after[0] }]);
    expect(d.removed).toEqual([before[1]]);
    expect(d.added).toEqual([after[2]]);
    expect(d.unchanged).toBe(1);
    expect([d.beforeTotal, d.afterTotal, d.delta]).toEqual(["1800.00", "3000.00", "1200.00"]);
  });
  it("ชื่อซ้ำจับคู่ตามลำดับ", () => {
    const d = diffServices([L("SITE", "X", "", "1", "100"), L("SITE", "X", "", "1", "100")], [L("SITE", "X", "", "1", "100")]);
    expect(d.unchanged).toBe(1);
    expect(d.removed).toHaveLength(1);
  });
});
