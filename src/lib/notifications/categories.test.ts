import { describe, expect, it } from "vitest";
import { categoryOf, retentionStart, tabsFor } from "./categories";

describe("categoryOf", () => {
  it("การจอง: กบข. ต้องยืนยัน / กบท. ต้องผูกสัญญา / ที่ไม่ต้องทำต่อเป็น 'การจอง'", () => {
    expect(categoryOf("RESERVATION_CREATED", "KBK", { todo: true })).toBe("TO_CONFIRM");
    expect(categoryOf("RESERVATION_CREATED", "KBK", { todo: false })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_CREATED", "KBT", { todo: false })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_CREATED", "KBT", { todo: true })).toBe("TO_LINK");
    expect(categoryOf("RESERVATION_CONFIRMED", "KBT", { todo: true })).toBe("TO_LINK");
    expect(categoryOf("RESERVATION_CONFIRMED", "KBT", { todo: false })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_REJECTED", "KBT")).toBe("RESERVATION");
  });
  it("แจ้งเตือนเก่าที่ไม่มี todo: อนุมานจากข้อความ", () => {
    expect(categoryOf("RESERVATION_CONFIRMED", "KBT", { text: "กบข./กดส. ยืนยันการจอง core Fiber ของ ก — ใช้งานแล้ว รอ กบท. ผูกสัญญา" })).toBe("TO_LINK");
    expect(categoryOf("RESERVATION_CONFIRMED", "KBT", { text: "กบข./กดส. ยืนยันการจอง core Fiber ของ ก — เป็น กฟภ. ใช้งาน" })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_CONFIRMED", "KBT", { text: "กบข./กดส. ยืนยันการจอง core Fiber ของ ก — เป็น กฟภ.ใช้เอง" })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_CREATED", "KBK", { text: "กบท. ขอจองให้ ก core Fiber — รอยืนยัน" })).toBe("TO_CONFIRM");
    expect(categoryOf("RESERVATION_CREATED", "KBT", { text: "กบข./กดส. จองให้ ก core Fiber — รอยืนยัน" })).toBe("RESERVATION");
    expect(categoryOf("RESERVATION_CREATED", "KBT", { text: "กบข./กดส. บันทึกว่า ก ใช้ core Fiber อยู่แล้ว — รอผูกสัญญา" })).toBe("TO_LINK");
  });
  it("ประเภทอื่น", () => {
    expect(categoryOf("ASSET_CHANGED", "KBT")).toBe("CHANGE");
    expect(categoryOf("FAULT", "KDS")).toBe("FAULT");
    expect(categoryOf("CONTRACT_CREATED", "KBK")).toBe("CONTRACT");
    expect(categoryOf("DOCUMENT_ADDED", "KDS")).toBe("DOCUMENT");
    expect(categoryOf("OTDR_DUE", "KBT")).toBe("DUE");
    expect(categoryOf("ROUTE_CHANGED", "KBK")).toBe("OTHER"); // ประเภทเดิมที่เลิกสร้างแล้ว
    expect(categoryOf("CONNECTION_SENT", "KBT", { todo: true })).toBe("TO_QUOTE");
    expect(categoryOf("CONNECTION_SENT", "KBT", { todo: true })).toBe("TO_QUOTE");
  });
});

describe("tabsFor", () => {
  it("แท็บตามหน่วยงาน; 'อื่น ๆ' ต่อท้ายเมื่อมีรายการ", () => {
    expect(tabsFor("KBT", new Set())).toEqual(["TO_QUOTE", "TO_LINK", "RESERVATION", "CHANGE", "DUE"]);
    expect(tabsFor("KBK", new Set())).toEqual(["TO_CONFIRM", "FAULT", "CONTRACT", "DOCUMENT"]);
    expect(tabsFor("KDS", new Set(["OTHER"]))).toEqual(["FAULT", "CONTRACT", "DOCUMENT", "OTHER"]);
  });
});

describe("retentionStart", () => {
  it("ย้อนหลัง 3 เดือน", () => {
    expect(retentionStart(new Date("2026-12-02T03:00:00Z")).toISOString().slice(0, 10)).toBe("2026-09-02");
  });
});
