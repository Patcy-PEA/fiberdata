import { describe, expect, it } from "vitest";
import { parseCancelUseReason, parseDecisionNote, parseNoContractReason, parseReservation } from "./validate";

const src = (o: Record<string, string>) => ({ get: (n: string) => o[n] });
const base = { requesterName: "  สมชาย   ใจดี ", phone: "02-123 4567", orgKind: "EXTERNAL", orgName: " บริษัท  ก ", customerId: "c1", reason: " ขอจองไว้ก่อน " };

describe("parseReservation", () => {
  it("ข้อมูลครบ → ok และตัด/ยุบช่องว่าง", () => {
    expect(parseReservation(src(base))).toEqual({
      ok: true,
      data: { requesterName: "สมชาย ใจดี", phone: "02-123 4567", orgKind: "EXTERNAL", orgName: "บริษัท ก", customerId: "c1", reason: "ขอจองไว้ก่อน" },
    });
  });

  it("ขาดชื่อ/หน่วยงาน/เหตุผล → error", () => {
    const r = parseReservation(src({ orgKind: "INTERNAL" }));
    expect(r).toEqual({ ok: false, errors: { requesterName: "ระบุชื่อผู้ขอจอง", orgName: "ระบุชื่อหน่วยงาน", reason: "ระบุเหตุผล" } });
  });

  it("เบอร์ไม่บังคับ: ว่าง → null", () => {
    const r = parseReservation(src({ ...base, phone: "" }));
    expect(r.ok && r.data.phone).toBeNull();
  });

  it("เบอร์ที่กรอกแต่ผิดรูปแบบ/ยาวเกิน 30 → error", () => {
    for (const phone of ["abc", "1".repeat(31), "---", "()", "+ - ()"]) {
      expect(parseReservation(src({ ...base, phone }))).toEqual({ ok: false, errors: { phone: "เบอร์ติดต่อไม่ถูกต้อง" } });
    }
    expect(parseReservation(src({ ...base, phone: "+66 (2) 123-4567" })).ok).toBe(true);
  });

  it("orgKind นอก INTERNAL/EXTERNAL → error", () => {
    expect(parseReservation(src({ ...base, orgKind: "X" }))).toEqual({ ok: false, errors: { orgKind: "เลือกภายใน/ภายนอก" } });
  });

  it("INTERNAL ทิ้ง customerId; EXTERNAL ว่าง → null", () => {
    const a = parseReservation(src({ ...base, orgKind: "INTERNAL" }));
    expect(a.ok && a.data.customerId).toBeNull();
    const b = parseReservation(src({ ...base, customerId: "" }));
    expect(b.ok && b.data.customerId).toBeNull();
  });

  it("เหตุผลยาวเกิน 500 → error", () => {
    const r = parseReservation(src({ ...base, reason: "ก".repeat(501) }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.reason).toBeTruthy();
    expect(parseReservation(src({ ...base, reason: "ก".repeat(500) })).ok).toBe(true);
  });
});

describe("parseDecisionNote", () => {
  const fd = (note?: string) => ({ get: (n: string) => (n === "note" ? (note ?? null) : null) });
  it("ตัดช่องว่าง คืนเหตุผล", () => {
    expect(parseDecisionNote(fd("  core ชำรุด  "))).toEqual({ ok: true, note: "core ชำรุด" });
  });
  it("ว่าง/ช่องว่างล้วน/ไม่ส่งมา → error", () => {
    for (const v of ["", "   ", undefined]) expect(parseDecisionNote(fd(v))).toEqual({ ok: false, errors: { note: "ระบุเหตุผลที่ไม่รับ" } });
  });
  it("ยาวเกิน 500 → error", () => {
    expect(parseDecisionNote(fd("ก".repeat(501)))).toMatchObject({ ok: false, errors: { note: expect.any(String) } });
  });
});

describe("parseCancelUseReason / parseNoContractReason", () => {
  const fd = (note?: string) => ({ get: (n: string) => (n === "note" ? (note ?? null) : null) });
  it("ตัดช่องว่าง คืนเหตุผล", () => {
    expect(parseCancelUseReason(fd("  เลิกใช้งาน  "))).toEqual({ ok: true, note: "เลิกใช้งาน" });
    expect(parseNoContractReason(fd("  ในเครือ  "))).toEqual({ ok: true, note: "ในเครือ" });
  });
  it("ว่าง/ช่องว่างล้วน/ไม่ส่งมา → error ข้อความตามเรื่อง", () => {
    for (const v of ["", "   ", undefined]) {
      expect(parseCancelUseReason(fd(v))).toEqual({ ok: false, errors: { note: "ระบุเหตุผลที่ยกเลิกการใช้งาน" } });
      expect(parseNoContractReason(fd(v))).toEqual({ ok: false, errors: { note: "ระบุเหตุผลที่ไม่ต้องทำสัญญา" } });
    }
  });
  it("ยกเลิกการจอง: ข้อความ error ใช้คำว่า การจอง", () => {
    expect(parseCancelUseReason(fd(""), "การจอง")).toEqual({ ok: false, errors: { note: "ระบุเหตุผลที่ยกเลิกการจอง" } });
    expect(parseCancelUseReason(fd(" จองผิด "), "การจอง")).toEqual({ ok: true, note: "จองผิด" });
  });
  it("ยาวเกิน 500 → error", () => {
    expect(parseCancelUseReason(fd("ก".repeat(501)))).toMatchObject({ ok: false });
    expect(parseNoContractReason(fd("ก".repeat(501)))).toMatchObject({ ok: false });
  });
});
