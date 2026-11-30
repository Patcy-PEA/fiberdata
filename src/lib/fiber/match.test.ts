import { describe, expect, it } from "vitest";
import { isOwnHold } from "./match";

describe("isOwnHold", () => {
  const cell = (orgName: string | null) => ({ reservation: orgName == null ? null : { orgName } });
  it("ชื่อหน่วยงานของใบตรงกับชื่อบริษัทของรายการ → ของคู่สัญญานี้", () => {
    expect(isOwnHold(cell("บริษัท คลองหลวง ยูทิลิตี้ จำกัด"), "บริษัท คลองหลวง ยูทิลิตี้ จำกัด")).toBe(true);
  });
  it("ต่างแค่ช่องว่างหัวท้าย/ซ้ำ → ยังตรง", () => {
    expect(isOwnHold(cell("  บริษัท  คลองหลวง ยูทิลิตี้   จำกัด "), "บริษัท คลองหลวง ยูทิลิตี้ จำกัด")).toBe(true);
  });
  it("ชื่อต่าง / ไม่มีใบจอง → ไม่ใช่", () => {
    expect(isOwnHold(cell("บริษัท แสงไทยพลังงาน จำกัด"), "บริษัท คลองหลวง ยูทิลิตี้ จำกัด")).toBe(false);
    expect(isOwnHold(cell(null), "บริษัท คลองหลวง ยูทิลิตี้ จำกัด")).toBe(false);
  });
});
