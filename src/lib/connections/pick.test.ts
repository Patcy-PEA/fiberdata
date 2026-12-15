import { describe, expect, it } from "vitest";
import { formatNumbers, parseNumbers, toggleNumber } from "./pick";

describe("เลือก core/port ที่ว่าง", () => {
  it("อ่านช่วงและเลขเดี่ยวปนกัน", () => {
    expect(parseNumbers("1-3, 5")).toEqual([1, 2, 3, 5]);
    expect(parseNumbers("")).toEqual([]);
    expect(parseNumbers("ก, 4 ,4")).toEqual([4]);
  });
  it("รวมเลขติดกันเป็นช่วง", () => {
    expect(formatNumbers([5, 1, 2, 3, 7])).toBe("1-3, 5, 7");
    expect(formatNumbers([])).toBe("");
  });
  it("กดเลือก/ยกเลิกเลขเดียวโดยไม่ทำลายช่วงที่พิมพ์ไว้", () => {
    expect(toggleNumber("1-2", 3)).toBe("1-3");
    expect(toggleNumber("1-3", 2)).toBe("1, 3");
    expect(toggleNumber("", 4)).toBe("4");
  });
  it("ช่วงที่กว้างผิดปกติไม่ทำให้ค้าง", () => {
    expect(parseNumbers("1-99999999").length).toBeLessThanOrEqual(5000);
  });
});
