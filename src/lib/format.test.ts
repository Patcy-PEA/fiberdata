import { describe, expect, it } from "vitest";
import { fmtShortTh } from "@/lib/dashboard/format";
import { formatDateTimeBE, formatDmyBE, formatNotifDateTh, formatRelativeTh } from "./format";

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

describe("formatNotifDateTh", () => {
  const now = new Date("2026-12-02T05:00:00Z"); // 02/12/2569 12:00 เวลาไทย
  it("วันนี้ / เมื่อวาน / วัน-เดือน-ปี พ.ศ. (ไม่ใช้ เมื่อวานซืน)", () => {
    expect(formatNotifDateTh(new Date("2026-12-02T00:10:00Z"), now)).toBe("วันนี้");
    expect(formatNotifDateTh(new Date("2026-12-01T10:00:00Z"), now)).toBe("เมื่อวาน");
    expect(formatNotifDateTh(new Date("2026-11-30T10:00:00Z"), now)).toBe("30/11/2569");
  });
  it("ใช้วันปฏิทินเวลาไทย: 22:00 UTC ของวันก่อน = 05:00 วันนี้ของไทย", () => {
    expect(formatNotifDateTh(new Date("2026-12-01T22:00:00Z"), now)).toBe("วันนี้");
  });
});

describe("fmtShortTh", () => {
  it("ล้านบาท 2 ตำแหน่ง / ต่ำกว่าล้านแสดงเต็ม", () => {
    expect(fmtShortTh("2526449.50")).toBe("2.53 ล้านบาท");
    expect(fmtShortTh("1000000")).toBe("1.00 ล้านบาท");
    expect(fmtShortTh("94219.8")).toBe("94,219.80 บาท");
    expect(fmtShortTh(0)).toBe("0.00 บาท");
  });
});
