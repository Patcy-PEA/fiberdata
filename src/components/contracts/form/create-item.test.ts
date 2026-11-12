import { describe, expect, it } from "vitest";
import { CREATE_ID, createLabel, withCreateItem } from "./create-item";

const cs = [{ id: "1", companyName: "Acme Systems Co." }];

describe("withCreateItem", () => {
  it("เก็บข้อความที่พิมพ์ครบ (ตัด/ยุบช่องว่างเท่านั้น ตัว s ไม่หาย)", () => {
    const r = withCreateItem(cs, "  Global   Systems  Co ", true);
    expect(r.at(-1)).toEqual({ id: CREATE_ID, companyName: "Global Systems Co" });
  });
  it("ตรงชื่อเดิมทุกตัว (ไม่สนตัวพิมพ์/ช่องว่าง) → รายการเพิ่มชื่อว่าง (ไม่เติมชื่อซ้ำ)", () => {
    const r = withCreateItem(cs, " acme   SYSTEMS co. ", true);
    expect(r).toHaveLength(2);
    expect(r.at(-1)).toEqual({ id: CREATE_ID, companyName: "" });
  });
  it("ยังไม่พิมพ์ → มีรายการเพิ่มชื่อว่างท้ายลิสต์เสมอ", () => {
    expect(withCreateItem(cs, "  ", true).at(-1)).toEqual({ id: CREATE_ID, companyName: "" });
  });
  it("ปิดใช้งาน → ไม่มีรายการเพิ่ม", () => {
    expect(withCreateItem(cs, "x", false)).toBe(cs);
    expect(withCreateItem(cs, "", false)).toBe(cs);
  });
  it("ข้อความบนรายการ", () => {
    expect(createLabel("")).toBe("+ เพิ่มคู่สัญญาใหม่");
    expect(createLabel("ก")).toBe('+ เพิ่มคู่สัญญาใหม่: "ก"');
  });
});
