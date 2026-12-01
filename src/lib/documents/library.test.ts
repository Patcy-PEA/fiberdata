import { describe, expect, it } from "vitest";
import { defaultTitle, parseTitle, TITLE_MAX } from "./library";

describe("parseTitle", () => {
  it("ตัดช่องว่างและยุบช่องว่างซ้อน", () => {
    expect(parseTitle("  ข้อเสนอ   การเช่า ")).toEqual({ ok: true, title: "ข้อเสนอ การเช่า" });
  });
  it("ว่าง/ไม่ใช่ข้อความ → error", () => {
    expect(parseTitle("   ").ok).toBe(false);
    expect(parseTitle(null).ok).toBe(false);
    expect(parseTitle(new File([], "x")).ok).toBe(false);
  });
  it("ยาวเกิน → error, พอดี → ผ่าน", () => {
    expect(parseTitle("ก".repeat(TITLE_MAX)).ok).toBe(true);
    expect(parseTitle("ก".repeat(TITLE_MAX + 1)).ok).toBe(false);
  });
});

describe("defaultTitle", () => {
  it("ตัดนามสกุลท้ายชื่อไฟล์เท่านั้น", () => {
    expect(defaultTitle("ข้อเสนอ final.v2.pdf")).toBe("ข้อเสนอ final.v2");
    expect(defaultTitle("noext")).toBe("noext");
  });
});
