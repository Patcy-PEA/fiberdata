import { describe, expect, it } from "vitest";
import { devRoleOverride } from "./auth";

describe("devRoleOverride (ตัวสลับ role เฉพาะ dev)", () => {
  it("production → ไม่สลับเลย", () => {
    expect(devRoleOverride({ NODE_ENV: "production", DEV_AS_ROLE: "TECH" })).toBeNull();
  });
  it("dev/test + DEV_AS_ROLE=TECH → TECH", () => {
    expect(devRoleOverride({ NODE_ENV: "development", DEV_AS_ROLE: "TECH" })).toBe("TECH");
    expect(devRoleOverride({ NODE_ENV: "test", DEV_AS_ROLE: "TECH" })).toBe("TECH");
  });
  it("ค่าอื่น / ไม่ตั้ง → ไม่สลับ", () => {
    for (const v of ["KBT", "ADMIN", "tech", "", undefined]) expect(devRoleOverride({ NODE_ENV: "development", DEV_AS_ROLE: v })).toBeNull();
  });
});
