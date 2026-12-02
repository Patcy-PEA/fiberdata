import { describe, expect, it } from "vitest";
import type { AuditActor, ChangeEvent } from "@/lib/audit/context";
import { addMonthsIso, expiryNotifications, guaranteeExpiryNotifications, notificationsForChange, otdrNotifications, workdaysBetween } from "./rules";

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
    const [n] = notificationsForChange(ev({ model: "RateTable", op: "create", after: { serviceType: "SITE", rate: "11000", unit: "ตู้/เดือน", effectiveFrom: "2027-01-01" } }), kbt, now);
    expect(n.payload.shortNotice).toBe(false);
  });

  it("เพิ่มเส้นทาง/ช่วงสาย ไม่แจ้งฝ่ายเทคนิคแล้ว (แจ้งตอนเพิ่มสัญญาแทน)", () => {
    expect(notificationsForChange(ev({ model: "ServiceLineItem", op: "create", after: { serviceType: "DARK_FIBER", origin: "A", destination: "B" } }), kbt, now)).toEqual([]);
    expect(notificationsForChange(ev({ model: "FiberSegment", op: "create", after: { nodeA: "A", nodeB: "B" } }), kbt, now)).toEqual([]);
  });

  describe("ชำรุด (FAULT)", () => {
    const base = { segmentId: "s", coreNumber: 5, serviceLineItemId: null, reservationId: null };
    it("core ชำรุด → กบข.+กดส. ไม่ว่า กบท. หรือเทคนิคตั้ง (เทคนิคระบุหน่วย → แจ้งอีกหน่วยเดียว)", () => {
      const e = ev({ model: "CoreAssignment", op: "update", before: { ...base, status: "FREE" }, after: { ...base, status: "FAULTY", statusReason: "สายขาด" } });
      const ns = notificationsForChange(e, kbt, now);
      expect(ns.map((n) => [n.recipientUnit, n.type])).toEqual([
        ["KBK", "FAULT"],
        ["KDS", "FAULT"],
      ]);
      expect(ns[0].payload).toMatchObject({ text: "core 5 ชำรุด", subject: "สายขาด", segmentId: "s", href: "/fiber/s" });
      expect(notificationsForChange(e, { ...tech, unit: "KBK" }, now).map((n) => n.recipientUnit)).toEqual(["KDS"]);
      expect(notificationsForChange(e, tech, now)).toEqual([]);
    });
    it("ชำรุดอยู่แล้วแก้เหตุผล → ไม่แจ้งซ้ำ; port ชำรุด → แจ้ง", () => {
      const f = { ...base, status: "FAULTY" };
      expect(notificationsForChange(ev({ model: "CoreAssignment", op: "update", before: f, after: { ...f, statusReason: "x" } }), kbt, now)).toEqual([]);
      const [p] = notificationsForChange(ev({ model: "BandwidthPort", op: "update", before: { status: "IN_USE", portNo: 7 }, after: { status: "FAULTY", portNo: 7, deviceId: "d1" } }), kbt, now);
      expect(p).toMatchObject({ recipientUnit: "KBK", type: "FAULT" });
      expect(p.payload).toMatchObject({ text: "port 7 ชำรุด", deviceId: "d1" });
    });
  });

  describe("ข้อมูลที่เกี่ยวกับบริษัทเปลี่ยน → กบท. (ASSET_CHANGED)", () => {
    const line = { segmentId: "s", coreNumber: 5, serviceLineItemId: "L", reservationId: null };
    it("เทคนิคแก้ core ของสัญญา → กบท. 1 รายการ; กบท. แก้เอง / core ไม่ผูกสัญญา → ไม่แจ้ง", () => {
      const e = ev({ model: "CoreAssignment", op: "update", before: { ...line, status: "IN_USE" }, after: { ...line, status: "FREE" } });
      const [n] = notificationsForChange(e, { ...tech, unit: "KBK" }, now);
      expect(n).toMatchObject({ recipientUnit: "KBT", type: "ASSET_CHANGED" });
      expect(n.payload).toMatchObject({ text: "กบข. แก้ไข core 5", subject: "ใช้งาน → ว่าง", lineItemId: "L" });
      expect(notificationsForChange(e, kbt, now)).toEqual([]);
      const free = { segmentId: "s", coreNumber: 5, serviceLineItemId: null, reservationId: null };
      expect(notificationsForChange(ev({ model: "CoreAssignment", op: "update", before: { ...free, status: "FREE" }, after: { ...free, status: "PEA_INTERNAL" } }), tech, now)).toEqual([]);
    });
    it("core ของการจอง (ถือโดยใบจอง) ไม่แจ้งราย core", () => {
      const held = { segmentId: "s", coreNumber: 5, serviceLineItemId: null, reservationId: "r1" };
      expect(
        notificationsForChange(ev({ model: "CoreAssignment", op: "update", before: { ...held, status: "FREE", reservationId: null }, after: { ...held, status: "RESERVED" } }), tech, now),
      ).toEqual([]);
    });
    it("port ของคู่สัญญา / ทรัพย์สินของบริษัท / การจองท่อ → กบท.; ไม่ใช่ของบริษัท → ไม่แจ้ง", () => {
      const port = { status: "IN_USE", portNo: 3, ownerCustomerId: "c1", deviceId: "d1" };
      expect(notificationsForChange(ev({ model: "BandwidthPort", op: "create", after: port }), tech, now)[0].payload.text).toBe("กบข./กดส. เพิ่ม port 3");
      expect(notificationsForChange(ev({ model: "BandwidthPort", op: "create", after: { ...port, ownerCustomerId: null } }), tech, now)).toEqual([]);
      expect(notificationsForChange(ev({ model: "SiteAsset", op: "delete", before: { name: "ตู้ Rack", ownerCustomerId: "c1", siteId: "st" } }), tech, now)[0].payload).toMatchObject({
        text: "กบข./กดส. ลบทรัพย์สินในสถานที่",
        subject: "ตู้ Rack",
        href: "/sites/st",
      });
      expect(notificationsForChange(ev({ model: "SiteAsset", op: "create", after: { name: "x", ownerCustomerId: null } }), tech, now)).toEqual([]);
      expect(
        notificationsForChange(ev({ model: "DuctBooking", op: "update", before: { customerId: "c1", routeId: "rt" }, after: { customerId: "c1", routeId: "rt" } }), tech, now)[0].payload.href,
      ).toBe("/ducts/rt");
    });
  });

  describe("การจอง (Reservation)", () => {
    const res = { kind: "FIBER", orgName: "หน่วยงานตัวอย่าง", requesterName: "คุณตัวอย่าง", phone: "081-000-0000", orgKind: "EXTERNAL" };

    it("กบข./กดส. จอง (ฝั่งบริษัท) → แจ้ง กบท. 1 รายการ ข้อความสั้น ไม่ต้องทำต่อ", () => {
      const ns = notificationsForChange(ev({ id: "r1", model: "Reservation", op: "create", after: res }), tech, now);
      expect(ns).toHaveLength(1);
      expect(ns[0]).toMatchObject({ recipientUnit: "KBT", type: "RESERVATION_CREATED", sendEmail: false });
      expect(ns[0].payload).toMatchObject({ reservationId: "r1", kind: "FIBER", href: "/fiber?reservations=1", todo: false, text: "กบข./กดส. จอง core Fiber", subject: "หน่วยงานตัวอย่าง" });
    });

    it("เทคนิคจองให้หน่วยงานภายใน → ไม่แจ้ง กบท.; กดส. จอง → แจ้ง กบข. ให้ยืนยัน", () => {
      expect(notificationsForChange(ev({ model: "Reservation", op: "create", after: { ...res, orgKind: "INTERNAL" } }), tech, now)).toEqual([]);
      const ns = notificationsForChange(ev({ model: "Reservation", op: "create", after: { ...res, orgKind: "INTERNAL" } }), { ...tech, unit: "KDS" }, now);
      expect(ns.map((n) => n.recipientUnit)).toEqual(["KBK"]);
      expect(ns[0].payload).toMatchObject({ todo: true, text: "กดส. จอง core Fiber — รอยืนยัน" });
    });

    it("Bandwidth ลิงก์ไป /bandwidth", () => {
      const [n] = notificationsForChange(ev({ model: "Reservation", op: "create", after: { ...res, kind: "BANDWIDTH" } }), tech, now);
      expect(n.payload.text).toMatch(/port Bandwidth/);
      expect(n.payload.href).toBe("/bandwidth?reservations=1");
    });

    it("กบท. จอง → แจ้ง กบข. 1 รายการ ต้องยืนยัน (กดส. ไม่ได้รับ)", () => {
      const ns = notificationsForChange(ev({ model: "Reservation", op: "create", after: res }), kbt, now);
      expect(ns.map((n) => n.recipientUnit)).toEqual(["KBK"]);
      expect(ns[0].type).toBe("RESERVATION_CREATED");
      expect(ns[0].payload).toMatchObject({ todo: true, text: "กบท. ขอจอง core Fiber — รอยืนยัน" });
    });

    it("กบข. ยืนยัน → แจ้ง กบท.: ภายนอกรอผูกสัญญา (ต้องทำต่อ) / ภายในเป็น กฟภ.ใช้เอง", () => {
      const open = { ...res, status: "OPEN", confirmedAt: null };
      const [n] = notificationsForChange(
        ev({ id: "r1", model: "Reservation", op: "update", before: open, after: { ...open, status: "CONFIRMED", confirmedAt: "2026-11-30T03:00:00.000Z" } }),
        tech,
        now,
      );
      expect(n).toMatchObject({ recipientUnit: "KBT", type: "RESERVATION_CONFIRMED", sendEmail: false });
      expect(n.payload).toMatchObject({ reservationId: "r1", href: "/fiber?reservations=1", todo: true, text: "ยืนยันการจอง core Fiber — รอผูกสัญญา", subject: "หน่วยงานตัวอย่าง" });
      const inside = { ...open, orgKind: "INTERNAL" };
      const [m] = notificationsForChange(ev({ model: "Reservation", op: "update", before: inside, after: { ...inside, status: "CONFIRMED", confirmedAt: "2026-11-30T03:00:00.000Z" } }), tech, now);
      expect(m.payload).toMatchObject({ todo: false, text: "ยืนยันการจอง core Fiber — กฟภ. ใช้งาน" });
    });

    it("กบข. ไม่รับ → แจ้ง กบท. พร้อมเหตุผล", () => {
      const open = { ...res, status: "OPEN", decisionNote: null };
      const [n] = notificationsForChange(ev({ model: "Reservation", op: "update", before: open, after: { ...open, status: "CANCELLED", decisionNote: "core ชำรุด" } }), tech, now);
      expect(n).toMatchObject({ recipientUnit: "KBT", type: "RESERVATION_REJECTED", sendEmail: false });
      expect(n.payload).toMatchObject({ text: "ไม่รับการจอง core Fiber", subject: "หน่วยงานตัวอย่าง — core ชำรุด" });
    });

    it("พบการใช้งานอยู่แล้ว (observed): กบท. บันทึก → แจ้ง กบข. 1 รายการ; กบข. บันทึก → แจ้ง กบท. ให้ผูกสัญญา", () => {
      const seen = { ...res, observed: true, status: "CONFIRMED", confirmedAt: "2026-11-30T03:00:00.000Z" };
      const byKbt = notificationsForChange(ev({ id: "r9", model: "Reservation", op: "create", after: seen }), kbt, now);
      expect(byKbt.map((n) => n.recipientUnit)).toEqual(["KBK"]);
      expect(byKbt[0].payload).toMatchObject({ reservationId: "r9", href: "/fiber?reservations=1", todo: false, text: "กบท. พบว่ามีการใช้ core Fiber อยู่แล้ว" });
      const byTech = notificationsForChange(ev({ model: "Reservation", op: "create", after: { ...seen, kind: "BANDWIDTH" } }), tech, now);
      expect(byTech).toHaveLength(1);
      expect(byTech[0]).toMatchObject({ recipientUnit: "KBT", type: "RESERVATION_CREATED" });
      expect(byTech[0].payload).toMatchObject({ todo: true, text: "กบข./กดส. พบว่ามีการใช้ port Bandwidth อยู่แล้ว — รอผูกสัญญา", href: "/bandwidth?reservations=1" });
    });

    it("แก้ไข/ยกเลิก/ผูกสัญญา/ลบการจอง → ไม่แจ้ง", () => {
      expect(notificationsForChange(ev({ model: "Reservation", op: "update", before: res, after: { ...res, status: "CANCELLED" } }), tech, now)).toEqual([]);
      const done = { ...res, status: "CONFIRMED", confirmedAt: "2026-11-30T03:00:00.000Z" };
      expect(notificationsForChange(ev({ model: "Reservation", op: "update", before: done, after: { ...done, status: "LINKED" } }), kbt, now)).toEqual([]);
      expect(notificationsForChange(ev({ model: "Reservation", op: "update", before: done, after: { ...done, reason: "แก้" } }), kbt, now)).toEqual([]);
      expect(notificationsForChange(ev({ model: "Reservation", op: "delete", before: res }), kbt, now)).toEqual([]);
    });
  });

  it("กบท. เพิ่มสัญญาใหม่ → กบข.+กดส.", () => {
    const ns = notificationsForChange(ev({ id: "c1", model: "Contract", op: "create", after: { contractNo: "บ.2/2569", customerId: "cu" } }), kbt, now);
    expect(ns.map((n) => [n.recipientUnit, n.type])).toEqual([
      ["KBK", "CONTRACT_CREATED"],
      ["KDS", "CONTRACT_CREATED"],
    ]);
    expect(ns[0].payload).toMatchObject({ text: "เพิ่มสัญญาใหม่ บ.2/2569", contractId: "c1", customerId: "cu", href: "/contracts/c1" });
  });

  it("กบท. เพิ่มเอกสารดาวน์โหลด (คลังเอกสาร) → กบข.+กดส.; เอกสารแนบสัญญาไม่แจ้ง", () => {
    const ns = notificationsForChange(ev({ model: "Document", op: "create", after: { kind: "LIBRARY", title: "แบบฟอร์มขอใช้บริการ" } }), kbt, now);
    expect(ns.map((n) => [n.recipientUnit, n.type])).toEqual([
      ["KBK", "DOCUMENT_ADDED"],
      ["KDS", "DOCUMENT_ADDED"],
    ]);
    expect(ns[0].payload).toMatchObject({ text: "เพิ่มเอกสารดาวน์โหลด", subject: "แบบฟอร์มขอใช้บริการ", href: "/documents" });
    expect(notificationsForChange(ev({ model: "Document", op: "create", after: { kind: "CONTRACT" } }), kbt, now)).toEqual([]);
  });

  it("ยกเลิกสัญญา → กปร. + อีเมล; แก้ไขฟิลด์อื่นไม่แจ้ง", () => {
    const [n] = notificationsForChange(ev({ model: "Contract", op: "update", before: { status: "ACTIVE", contractNo: "บ.2/2569" }, after: { status: "CANCELLED", contractNo: "บ.2/2569" } }), kbt, now);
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

describe("guaranteeExpiryNotifications", () => {
  const g = (validTo: string, id = "g1", type = "E_LG") => ({ contractId: "c1", contractNo: "บ.1/2569", customerName: "ตัวอย่าง", guaranteeId: id, type, amount: "100000", validTo });

  it("เหลือ ≤ 60 วัน → แจ้ง 60; ≤ 30 วัน → แจ้งทั้ง 60 และ 30 ถึง กบท. พร้อมชื่อสัญญา/บริษัท", () => {
    expect(guaranteeExpiryNotifications([g("2027-01-05")], "2026-11-09").map((n) => n.payload.threshold)).toEqual([60]);
    const ns = guaranteeExpiryNotifications([g("2026-12-01")], "2026-11-09");
    expect(ns.map((n) => [n.recipientUnit, n.payload.threshold])).toEqual([
      ["KBT", 60],
      ["KBT", 30],
    ]);
    expect(ns[0].payload.text).toContain("บ.1/2569");
    expect(ns[0].payload.text).toContain("ตัวอย่าง");
    expect(ns[0].dedupeKey).toBe("guarantee:g1:60:2026-12-01");
  });

  it("ยังไกล / หมดอายุแล้ว → ไม่แจ้ง; หลายรายการแจ้งแยกกัน", () => {
    expect(guaranteeExpiryNotifications([g("2027-12-31"), g("2026-01-01")], "2026-11-09")).toEqual([]);
    expect(guaranteeExpiryNotifications([g("2026-11-20", "a", "CASH"), g("2026-11-25", "b")], "2026-11-09")).toHaveLength(4);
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
