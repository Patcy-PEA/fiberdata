import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, validateAvatar } from "./avatar";

describe("validateAvatar", () => {
  it("รับ JPG/PNG ขนาดไม่เกิน 2 MB", () => {
    expect(validateAvatar({ type: "image/jpeg", size: 1000 })).toEqual({ ok: true, ext: "jpg" });
    expect(validateAvatar({ type: "image/png", size: AVATAR_MAX_BYTES })).toEqual({ ok: true, ext: "png" });
  });
  it("ปฏิเสธไฟล์ว่าง ใหญ่เกิน หรือชนิดอื่น", () => {
    expect(validateAvatar({ type: "image/png", size: 0 }).ok).toBe(false);
    expect(validateAvatar({ type: "image/png", size: AVATAR_MAX_BYTES + 1 }).ok).toBe(false);
    expect(validateAvatar({ type: "application/pdf", size: 10 }).ok).toBe(false);
    expect(validateAvatar({ type: "image/svg+xml", size: 10 }).ok).toBe(false);
  });
});
