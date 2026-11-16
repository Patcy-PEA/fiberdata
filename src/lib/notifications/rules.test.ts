import { describe, expect, it } from "vitest";
import type { AuditActor, ChangeEvent } from "@/lib/audit/context";
import { addMonthsIso, expiryNotifications, notificationsForChange, otdrNotifications, workdaysBetween } from "./rules";

const kbt: AuditActor = { actor: "u1", role: "KBT" };
const tech: AuditActor = { actor: "u2", role: "TECH" };
const now = new Date("2026-11-09T03:00:00Z");
const ev = (e: Partial<ChangeEvent> & Pick<ChangeEvent, "model" | "op">): ChangeEvent => ({ id: "x", before: null, after: null, ...e });

describe("notificationsForChange", () => {
  it("เปลี่ยนอัตรา → กองการเงิน + อีเมล; ล่วงหน้าไม่ถึง 30 วันติดธง", () => {
    const [n] = notificationsForChange(
      ev({ model: "RateTable", op: "create", after: { serviceType: "DARK_FIBER", rate: "1200", unit: "core/km/month", effectiveFrom: new Date("2026-11-30") } }),
      kbt,
      now,
    );
    expect(n.recipientUnit).toBe("FINANCE");
    expect(n.sendEmail).toBe(true);
    expect(n.payload.shortNotice).toBe(true);
    expect(n.payload.noticeDays).toBe(21);
    expect(n.payload.text).toMatch(/น้อยกว่า 30 วัน/);
  });

  it("เปลี่ยนอัตราล่วงหน้า ≥ 30 วัน ไม่ติดธง", () => {
    const [n] = notificationsForChange(
      ev({ model: "RateTable", op: "create", after: { serviceType: "SITE", rate: "11000", unit: "ตู้/เดือน", effectiveFrom: "2027-01-01" } }),
      kbt,
      now,
    );
    expect(n.payload.shortNotice).toBe(false);
  });

  it("เพิ่มเส้นทาง Dark Fiber → กบข. และ กดส.", () => {
    const ns = notificationsForChange(
      ev({ model: "ServiceLineItem", op: "create", after: { serviceType: "DARK_FIBER", origin: "A", destination: "B" } }),
      kbt,
      now,
    );
    expect(ns.map((n) => n.recipientUnit)).toEqual(["KBK", "KDS"]);
    expect(ns[0].type).toBe("ROUTE_CHANGED");
  });

  it("ลบช่วงสายแบบซ่อน (deletedAt) → แจ้งว่าลบ", () => {
    const seg = { nodeA: "A", nodeB: "B", deletedAt: null };
    const [n] = notificationsForChange(ev({ model: "FiberSegment", op: "update", before: seg, after: { ...seg, deletedAt: new Date() } }), kbt, now);
    expect(n.payload.text).toBe("ลบช่วงสาย A → B");
  });

  it("รายการสถานที่ หรือแก้ฟิลด์ที่ไม่กระทบเส้นทาง → ไม่แจ้ง", () => {
    expect(notificationsForChange(ev({ model: "ServiceLineItem", op: "create", after: { serviceType: "SITE", origin: "สฟฟ." } }), kbt, now)).toEqual([]);
    expect(
      notificationsForChange(
        ev({ model: "ServiceLineItem", op: "update", before: { serviceType: "BANDWIDTH", origin: "A", note: "x" }, after: { serviceType: "BANDWIDTH", origin: "A", note: "y" } }),
        kbt,
        now,
      ),
    ).toEqual([]);
  });

  it("กบท. ปรับสถานะ core → แจ้งเทคนิค; เทคนิคปรับเอง → ไม่แจ้ง", () => {
    const e = ev({ model: "CoreAssignment", op: "update", before: { status: "FREE", coreNumber: 5 }, after: { status: "RESERVED", coreNumber: 5 } });
    expect(notificationsForChange(e, kbt, now)).toHaveLength(2);
    expect(notificationsForChange(e, tech, now)).toEqual([]);
    // ข้อความเป็นภาษาไทย พร้อมผู้ใช้และเหตุผล
    const internal = ev({ model: "CoreAssignment", op: "update", before: { status: "FREE", coreNumber: 5 }, after: { status: "PEA_INTERNAL", coreNumber: 5, usedBy: "กฟจ.ตัวอย่าง", statusReason: "SCADA" } });
    expect(notificationsForChange(internal, kbt, now)[0].payload.text).toBe("กบท. ปรับสถานะ core 5 เป็น กฟภ.ใช้เอง (กฟจ.ตัวอย่าง) — SCADA");
  });

  it("สร้าง/ลบ core ว่างที่ไม่ผูกสัญญา (เพิ่ม/ลบช่วงสาย ปรับจำนวน core) → ไม่แจ้งราย core; core ที่ผูกสัญญายังแจ้ง", () => {
    const free = { segmentId: "s", coreNumber: 25, status: "FREE", serviceLineItemId: null };
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "create", after: free }), kbt, now)).toEqual([]);
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "delete", before: free }), kbt, now)).toEqual([]);
    // core รอระบุที่สัญญาสร้าง/ลบ → ไม่แจ้งราย core (รายการบริการแจ้ง ServiceLineItem แล้ว)
    const pending = { segmentId: "s", coreNumber: null, status: "PENDING", serviceLineItemId: "L" };
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "create", after: pending }), kbt, now)).toEqual([]);
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "delete", before: pending }), kbt, now)).toEqual([]);
    // แก้สถานะ core รอระบุ/ผูกสัญญาด้วยมือยังแจ้ง
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "update", before: { ...pending, status: "PENDING" }, after: { ...pending, coreNumber: 4, status: "IN_USE" } }), kbt, now)).toHaveLength(2);
    // สถานะ core ว่างที่ กบท. ตั้งเป็นอย่างอื่นตอนสร้าง (core ที่ไม่มีแถว) ยังแจ้ง
    expect(notificationsForChange(ev({ model: "CoreAssignment", op: "create", after: { ...free, status: "FAULTY" } }), kbt, now)).toHaveLength(2);
  });

  it("ยกเลิกสัญญา → กปร. + อีเมล; แก้ไขฟิลด์อื่นไม่แจ้ง", () => {
    const [n] = notificationsForChange(
      ev({ model: "Contract", op: "update", before: { status: "ACTIVE", contractNo: "บ.2/2569" }, after: { status: "CANCELLED", contractNo: "บ.2/2569" } }),
      kbt,
      now,
    );
    expect(n).toMatchObject({ recipientUnit: "KPR", type: "CONTRACT_CANCELLED", sendEmail: true });
    expect(notificationsForChange(ev({ model: "Contract", op: "update", before: { status: "ACTIVE", note: "a" }, after: { status: "ACTIVE", note: "b" } }), kbt, now)).toEqual([]);
  });

  it("ปรับสัญญา (revision ใหม่) → กปร.; สัญญาต้นฉบับไม่แจ้ง", () => {
    expect(notificationsForChange(ev({ model: "ContractRevision", op: "create", after: { revisionType: "AMENDMENT", revisionNo: 1 } }), kbt, now)[0].recipientUnit).toBe("KPR");
    expect(notificationsForChange(ev({ model: "ContractRevision", op: "create", after: { revisionType: "ORIGINAL", revisionNo: 0 } }), kbt, now)).toEqual([]);
  });

  it("model อื่นไม่แจ้ง", () => {
    expect(notificationsForChange(ev({ model: "Customer", op: "update", before: {}, after: {} }), kbt, now)).toEqual([]);
  });
});

describe("expiryNotifications", () => {
  const c = (endDate: string, status = "ACTIVE") => ({ id: "c1", contractNo: "บ.1/2569", customerName: "ตัวอย่าง", endDate, status });

  it("เหลือ ≤ 90 วัน → แจ้ง 90; ≤ 60 วัน → แจ้งทั้ง 90 และ 60 (60 ส่งอีเมล)", () => {
    expect(expiryNotifications([c("2027-02-01")], "2026-11-09").map((n) => n.payload.threshold)).toEqual([90]);
    const ns = expiryNotifications([c("2026-12-31")], "2026-11-09");
    expect(ns.map((n) => [n.payload.threshold, n.sendEmail])).toEqual([
      [90, false],
      [60, true],
    ]);
    expect(ns[0].dedupeKey).toBe("expiry:c1:90:2026-12-31");
  });

  it("ยังไกล / หมดอายุแล้ว / ไม่ใช้งาน → ไม่แจ้ง", () => {
    expect(expiryNotifications([c("2028-12-31"), c("2026-01-01"), c("2026-12-01", "CANCELLED")], "2026-11-09")).toEqual([]);
  });
});

describe("OTDR", () => {
  it("วันทำการไม่นับเสาร์-อาทิตย์", () => {
    expect(workdaysBetween("2026-11-06", "2026-11-13")).toBe(5); // ศ. → ศ.
  });
  it("บวกเดือนแล้วตัดวันเกินเดือน", () => {
    expect(addMonthsIso("2026-08-31", 6)).toBe("2027-02-28");
  });
  it("แจ้งเมื่อเหลือ ≤ 10 วันทำการก่อนครบ 6 เดือน หรือเลยรอบแล้ว", () => {
    const seg = (last: string | null) => ({ id: "s", nodeA: "A", nodeB: "B", lastTestedAt: last, createdAt: "2026-01-01" });
    expect(otdrNotifications([seg("2026-05-20")], "2026-11-09")).toHaveLength(1); // ครบ 20 พ.ย. = 9 วันทำการ
    expect(otdrNotifications([seg("2026-06-30")], "2026-11-09")).toHaveLength(0); // ครบ 30 ธ.ค.
    const [late] = otdrNotifications([seg(null)], "2026-11-09"); // สร้าง ม.ค. ครบ ก.ค. → เลยรอบ
    expect(late.payload.text).toMatch(/^เลยรอบ/);
    expect(late.dedupeKey).toBe("otdr:s:2026-07-01");
  });
});
