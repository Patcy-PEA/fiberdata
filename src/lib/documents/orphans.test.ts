import { describe, expect, it } from "vitest";
import { orphanKeys } from "./orphans";

const now = new Date("2026-11-10T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3600_000);

describe("orphanKeys", () => {
  it("ไม่คืน key ที่ถูกอ้างอิง", () => {
    expect(orphanKeys([{ key: "a", modifiedAt: ago(48) }], new Set(["a"]), now)).toEqual([]);
  });
  it("คืน key ที่ไม่ถูกอ้างอิงและเก่ากว่า 24 ชม.", () => {
    expect(orphanKeys([{ key: "b", modifiedAt: ago(48) }], new Set(), now)).toEqual(["b"]);
  });
  it("ไม่คืนไฟล์ที่เพิ่งอัปโหลด (1 ชม.)", () => {
    expect(orphanKeys([{ key: "c", modifiedAt: ago(1) }], new Set(), now)).toEqual([]);
  });
});
