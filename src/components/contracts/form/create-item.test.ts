import { describe, expect, it } from "vitest";
import { CREATE_ID, withCreateItem } from "./create-item";

const cs = [{ id: "1", companyName: "Acme Systems Co." }];

describe("withCreateItem", () => {
  it("เก็บข้อความที่พิมพ์ครบ (ตัด/ยุบช่องว่างเท่านั้น ตัว s ไม่หาย)", () => {
    const r = withCreateItem(cs, "  Global   Systems  Co ", true);
    expect(r.at(-1)).toEqual({ id: CREATE_ID, companyName: "Global Systems Co" });
  });
  it("ตรงชื่อเดิมทุกตัว (ไม่สนตัวพิมพ์/ช่องว่าง) → ไม่มีรายการเพิ่ม", () => {
    expect(withCreateItem(cs, " acme   SYSTEMS co. ", true)).toBe(cs);
  });
  it("ปิดใช้งานหรือยังไม่พิมพ์ → ไม่มีรายการเพิ่ม", () => {
    expect(withCreateItem(cs, "x", false)).toBe(cs);
    expect(withCreateItem(cs, "  ", true)).toBe(cs);
  });
});
