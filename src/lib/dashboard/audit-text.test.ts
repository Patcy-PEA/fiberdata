import { describe, expect, it } from "vitest";
import { describeAudit, fieldValue } from "./audit-text";

const base = { entityId: "x1", actor: "demo-kbt", role: "KBT" };

describe("describeAudit — ประวัติเป็นประโยค ไม่แสดงข้อมูลดิบ", () => {
  const doc = {
    id: "cmwiudqeq000vd0t816zm3afa",
    kind: "OTHER",
    title: "ยืนยัน",
    fileKey: "2026/11/d17b48de.pdf",
    fileName: "ABPR1 ขอยืนยัน.pdf",
    fiberSegmentId: "seg1",
    contractId: null,
    measuredAt: null,
  };

  it("ลบเอกสารที่แนบกับเส้นทาง → บอกบัญชี หน้า ส่วน และชื่อเอกสาร", () => {
    const t = describeAudit({ ...base, entity: "Document", field: null, oldValue: doc, newValue: null });
    expect(t.title).toBe('ลบเอกสาร "ยืนยัน"');
    expect(t.sentence).toBe('demo-kbt (กบท.) ลบเอกสาร "ยืนยัน" ในหน้า Fiber optic ส่วนเอกสารแนบ');
    expect(t.details).toEqual([
      { k: "ประเภทเอกสาร", v: "อื่น ๆ" },
      { k: "ชื่อเอกสาร", v: "ยืนยัน" },
      { k: "ชื่อไฟล์", v: "ABPR1 ขอยืนยัน.pdf" },
    ]);
    expect(t.sentence).not.toMatch(/[{}]|fileKey|cmw/);
  });

  it("เอกสารที่แนบกับสัญญา → หน้าสัญญา", () => {
    const t = describeAudit({ ...base, entity: "Document", field: null, oldValue: null, newValue: { ...doc, fiberSegmentId: null, contractId: "c1" } });
    expect(t.sentence).toBe('demo-kbt (กบท.) เพิ่มเอกสาร "ยืนยัน" ในหน้าสัญญา ส่วนเอกสารแนบ');
  });

  it("แก้สถานะ core → ป้ายไทย จาก/เป็น", () => {
    const t = describeAudit({ ...base, role: "TECH", actor: "tech1", entity: "CoreAssignment", field: "status", oldValue: "FREE", newValue: "RESERVED" });
    expect(t.title).toBe("แก้ไขสถานะ · สถานะ core");
    expect(t.sentence).toBe('tech1 (กบข./กดส.) แก้ไขสถานะ ในหน้า Fiber optic ส่วนสถานะ core จาก "ว่าง" เป็น "จอง"');
    expect(t.change).toEqual({ before: "ว่าง", after: "จอง" });
  });

  it("เพิ่มเส้นทาง → ชื่อเป็น ต้นทาง – ปลายทาง", () => {
    const t = describeAudit({ ...base, entity: "FiberSegment", field: null, oldValue: null, newValue: { nodeA: "สฟ.ระยอง", nodeB: "สฟ.มาบตาพุด", totalCores: 24 } });
    expect(t.title).toBe('เพิ่มช่วงสาย "สฟ.ระยอง – สฟ.มาบตาพุด"');
  });
});

describe("fieldValue", () => {
  it("เงิน / วันที่ / ค่าว่าง", () => {
    expect(fieldValue("RateTable", "rate", "11000.5")).toBe("11,000.50 บาท");
    expect(fieldValue("Contract", "endDate", "2027-03-31T00:00:00.000Z")).toBe("31/03/2570");
    expect(fieldValue("Contract", "status", "CANCELLED")).toBe("ยกเลิก");
    expect(fieldValue("Customer", "address", null)).toBe("ไม่ระบุ");
  });
});

describe("แก้ช่องที่เดิมว่าง / ช่องอ้างอิง", () => {
  it("ค่าเดิมว่างแต่มี field → นับเป็นแก้ไข ไม่ใช่เพิ่ม", () => {
    const t = describeAudit({ ...base, entity: "CoreAssignment", field: "statusReason", oldValue: null, newValue: "ซ่อมสาย" });
    expect(t.action).toBe("แก้ไข");
    expect(t.sentence).toBe('demo-kbt (กบท.) แก้ไขเหตุผลของสถานะ ในหน้า Fiber optic ส่วนสถานะ core จาก "ไม่ระบุ" เป็น "ซ่อมสาย"');
  });
  it("รหัสเขต/จังหวัด → ชื่อ", () => {
    const names = new Map([["r1", "กฟก.1 พระนครศรีอยุธยา"]]);
    const t = describeAudit({ ...base, entity: "Customer", field: "regionId", oldValue: null, newValue: "r1" }, names);
    expect(t.change).toEqual({ before: "ไม่ระบุ", after: "กฟก.1 พระนครศรีอยุธยา" });
  });
});
