import { describe, expect, it } from "vitest";
import { formatDateTimeBE, formatDmyBE, formatRelativeTh } from "./format";

describe("วันที่ไทย วัน/เดือน/ปี พ.ศ.", () => {
  it("formatDmyBE", () => {
    expect(formatDmyBE("2026-02-11")).toBe("11/02/2569");
    expect(formatDmyBE(null)).toBe("—");
  });
  it("formatDateTimeBE ใช้เวลาไทย", () => {
    expect(formatDateTimeBE(new Date("2026-11-08T20:05:00Z"))).toBe("09/11/2569 03:05");
  });
  it("เกิน 7 วันแสดงเป็น วัน/เดือน/ปี", () => {
    expect(formatRelativeTh(new Date("2026-10-01T05:00:00Z"), new Date("2026-11-09T05:00:00Z"))).toBe("01/10/2569");
  });
});
