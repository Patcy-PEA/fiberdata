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

  it("port Bandwidth: เพิ่ม/ลบแถว = สถานะ ว่าง ↔ จอง/ชำรุด, แก้ status = ป้ายไทย", () => {
    const row = { id: "p1", portNo: 5, status: "RESERVED" };
    const add = describeAudit({ ...base, entity: "BandwidthPort", field: null, oldValue: null, newValue: row });
    expect(add.title).toBe("แก้ไขสถานะ · port 5");
    expect(add.change).toEqual({ before: "ว่าง", after: "จอง" });
    const del = describeAudit({ ...base, entity: "BandwidthPort", field: null, oldValue: { ...row, status: "FAULTY" }, newValue: null });
    expect(del.change).toEqual({ before: "ชำรุด", after: "ว่าง" });
    const upd = describeAudit({ ...base, entity: "BandwidthPort", field: "status", oldValue: "RESERVED", newValue: "IN_USE" }, undefined, new Map([["x1", { portNo: 5, deviceName: "SW-1" }]]));
    expect(upd.title).toBe("แก้ไขสถานะ · port 5 อุปกรณ์ SW-1");
    expect(upd.change).toEqual({ before: "จอง", after: "ใช้งาน" });
  });

  it("แก้สถานะ core → ป้ายไทย จาก/เป็น", () => {
    const t = describeAudit({ ...base, role: "TECH", actor: "tech1", entity: "CoreAssignment", field: "status", oldValue: "FREE", newValue: "RESERVED" });
    expect(t.title).toBe("แก้ไขสถานะ · สถานะ core");
    expect(t.sentence).toBe('tech1 (กบข./กดส.) แก้ไข "สถานะ" ของสถานะ core จาก "ว่าง" เป็น "จอง" ในหน้า Fiber optic ส่วนสถานะ core');
    expect(t.change).toEqual({ before: "ว่าง", after: "จอง" });
  });

  it("เพิ่มเส้นทาง → ชื่อเป็น ต้นทาง – ปลายทาง", () => {
    const t = describeAudit({ ...base, entity: "FiberSegment", field: null, oldValue: null, newValue: { nodeA: "สฟ.ระยอง", nodeB: "สฟ.มาบตาพุด", totalCores: 24 } });
    expect(t.title).toBe('เพิ่มเส้นทาง "สฟ.ระยอง – สฟ.มาบตาพุด"');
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
    expect(t.sentence).toBe('demo-kbt (กบท.) แก้ไข "เหตุผลของสถานะ" ของสถานะ core จาก "ไม่ระบุ" เป็น "ซ่อมสาย" ในหน้า Fiber optic ส่วนสถานะ core');
  });
  it("รหัสเขต/จังหวัด → ชื่อ", () => {
    const names = new Map([["r1", "กฟก.1 พระนครศรีอยุธยา"]]);
    const t = describeAudit({ ...base, entity: "Customer", field: "regionId", oldValue: null, newValue: "r1" }, names);
    expect(t.change).toEqual({ before: "ไม่ระบุ", after: "กฟก.1 พระนครศรีอยุธยา" });
  });
});

describe("ลบเส้นทางแบบเก็บประวัติ (deletedAt)", () => {
  const records = new Map([["seg9", { nodeA: "สฟ.บ้านโป่ง", nodeB: "สฟ.ราชบุรี", totalCores: 24 }]]);
  const del = { ...base, entityId: "seg9", entity: "FiberSegment", field: "deletedAt", oldValue: null, newValue: "2026-11-16T06:41:06.635Z" };

  it("บอกว่าลบเส้นทางไหน ต้นทาง–ปลายทาง", () => {
    const t = describeAudit(del, undefined, records);
    expect(t.action).toBe("ลบ");
    expect(t.title).toBe('ลบเส้นทาง "สฟ.บ้านโป่ง – สฟ.ราชบุรี"');
    expect(t.sentence).toBe('demo-kbt (กบท.) ลบเส้นทาง "สฟ.บ้านโป่ง – สฟ.ราชบุรี" ในหน้า Fiber optic ส่วนข้อมูลเส้นทาง');
    expect(t.details).toEqual([
      { k: "ต้นทาง", v: "สฟ.บ้านโป่ง" },
      { k: "ปลายทาง", v: "สฟ.ราชบุรี" },
      { k: "จำนวน core", v: "24" },
    ]);
  });

  it("ล้าง deletedAt = กู้คืน", () => {
    const t = describeAudit({ ...del, oldValue: del.newValue, newValue: null }, undefined, records);
    expect(t.action).toBe("กู้คืน");
    expect(t.title).toBe('กู้คืนเส้นทาง "สฟ.บ้านโป่ง – สฟ.ราชบุรี"');
  });

  it("แก้สถานะ core บอกเลข core และเส้นทาง", () => {
    const recs = new Map([["c1", { coreNumber: 7, nodeA: "A", nodeB: "B" }]]);
    const t = describeAudit({ ...base, entityId: "c1", entity: "CoreAssignment", field: "status", oldValue: "FREE", newValue: "IN_USE" }, undefined, recs);
    expect(t.sentence).toBe('demo-kbt (กบท.) แก้ไข "สถานะ" ของ core 7 เส้นทาง A – B จาก "ว่าง" เป็น "ใช้งาน" ในหน้า Fiber optic ส่วนสถานะ core');
  });
});

describe("หน้าที่เกี่ยวข้อง + what (ใช้เลือกไอคอน/สี และบรรทัด 5W)", () => {
  it("core → fiber, เอกสารแนบกับสัญญา → contracts, อุปกรณ์ Bandwidth → bandwidth", () => {
    const core = describeAudit({ ...base, entity: "CoreAssignment", field: "status", oldValue: "FREE", newValue: "RESERVED" });
    expect(core.pageKey).toBe("fiber");
    expect(core.what).toBe("สถานะ · สถานะ core");
    expect(core.title).toBe(`${core.action}${core.what}`);

    const doc = describeAudit({ ...base, entity: "Document", field: null, oldValue: null, newValue: { title: "ยืนยัน", contractId: "c1" } });
    expect(doc.pageKey).toBe("contracts");

    const bw = describeAudit({ ...base, entity: "BandwidthDevice", field: null, oldValue: null, newValue: { name: "Router 1" } });
    expect(bw.pageKey).toBe("bandwidth");
    expect(bw.what).toBe('อุปกรณ์ Bandwidth "Router 1"');
  });
});
