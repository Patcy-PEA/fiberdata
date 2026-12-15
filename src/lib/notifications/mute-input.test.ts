import { describe, expect, it } from "vitest";
import { mutedFromChecked } from "./mute-input";

describe("mutedFromChecked", () => {
  it("หมวดที่ไม่ติ๊ก = ปิดรับ", () => expect(mutedFromChecked("KBT", ["TO_LINK", "DUE"])).toEqual(["TO_QUOTE", "RESERVATION", "CHANGE"]));
  it("ไม่ติ๊กเลย = ปิดทั้งหมด; ติ๊กครบ = ไม่ปิด", () => {
    expect(mutedFromChecked("KPR", [])).toEqual(["CONTRACT"]);
    expect(mutedFromChecked("KBK", ["TO_CONFIRM", "FAULT", "CONTRACT", "DOCUMENT"])).toEqual([]);
  });
  it("ค่านอกหมวดของหน่วยงานถูกละเลย", () => expect(mutedFromChecked("KPR", ["CONTRACT", "FAULT", "x"])).toEqual([]));
});
