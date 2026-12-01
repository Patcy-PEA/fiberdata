import { describe, expect, it } from "vitest";
import { parseUser } from "./validate";

const fd = (o: Record<string, string>) => new Map(Object.entries(o));
const ok = { displayName: "  สมชาย  ใจดี ", email: " Somchai@PEA.co.th ", role: "TECH", unitName: "  กองระบบสื่อสาร ", active: "on" };

describe("parseUser", () => {
  it("ตัดช่องว่าง, อีเมลเป็นตัวพิมพ์เล็ก, ชื่อกองพิมพ์อิสระ, active จาก checkbox", () => {
    expect(parseUser(fd(ok))).toEqual({
      ok: true,
      data: { displayName: "สมชาย ใจดี", email: "somchai@pea.co.th", role: "TECH", unitName: "กองระบบสื่อสาร", active: true },
    });
    const r = parseUser(fd({ ...ok, active: "" }));
    expect(r.ok && r.data.active).toBe(false);
  });
  it("รายงานทุกช่องที่ผิด", () => {
    const r = parseUser(fd({ displayName: "", email: "x", role: "ADMIN", unitName: "" }));
    expect(r).toEqual({
      ok: false,
      errors: { displayName: expect.any(String), email: expect.any(String), role: expect.any(String), unitName: expect.any(String) },
    });
  });
});
