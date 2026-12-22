import { describe, expect, it } from "vitest";
import { parseConnectDate, parseOptionalConnectDate, parseUsedSince } from "./validate";

const src = (v: string | undefined) => ({ get: (n: string) => (n === "connectDate" ? v : undefined) });

describe("parseUsedSince (วันที่ใช้งาน)", () => {
  const used = (v: string | undefined) => ({ get: (n: string) => (n === "usedSince" ? v : undefined) });
  it("แปลง พ.ศ. และผูก error กับช่อง usedSince", () => {
    expect(parseUsedSince(used("11/02/2569"))).toEqual({ ok: true, date: new Date("2026-02-11T00:00:00Z") });
    expect(parseUsedSince(used(""))).toEqual({ ok: false, errors: { usedSince: "ระบุวันที่ใช้งาน" } });
    expect(parseUsedSince(used("30/02/2569"))).toMatchObject({ ok: false, errors: { usedSince: "วันที่ไม่ถูกต้อง" } });
  });
});

describe("parseConnectDate (วันที่เชื่อมต่อใช้งาน พิมแบบ ว/ด/ปปปป พ.ศ.)", () => {
  it("แปลง พ.ศ. เป็น ค.ศ. เที่ยงคืน UTC", () => {
    expect(parseConnectDate(src("11/02/2569"))).toEqual({ ok: true, date: new Date("2026-02-11T00:00:00Z") });
    expect(parseConnectDate(src("1/2/2569"))).toEqual({ ok: true, date: new Date("2026-02-01T00:00:00Z") });
  });
  it("ว่าง → ต้องระบุ", () => {
    expect(parseConnectDate(src(""))).toMatchObject({ ok: false, errors: { connectDate: "ระบุวันที่เชื่อมต่อใช้งาน" } });
    expect(parseConnectDate(src(undefined))).toMatchObject({ ok: false });
  });
  it("แผนตอนยืนยัน: ว่างได้ = ยังไม่ทราบแผน", () => {
    expect(parseOptionalConnectDate(src(""))).toEqual({ ok: true, date: null });
    expect(parseOptionalConnectDate(src("11/02/2569"))).toEqual({ ok: true, date: new Date("2026-02-11T00:00:00Z") });
    expect(parseOptionalConnectDate(src("30/02/2569"))).toMatchObject({ ok: false });
  });
  it("รูปแบบผิด → บอกรูปแบบ", () => {
    expect(parseConnectDate(src("2026-02-11"))).toMatchObject({ ok: false });
    expect(parseConnectDate(src("11/02/69"))).toMatchObject({ ok: false });
  });
  it("วันที่ไม่มีจริง → ไม่ถูกต้อง", () => {
    expect(parseConnectDate(src("30/02/2569"))).toMatchObject({ ok: false, errors: { connectDate: "วันที่ไม่ถูกต้อง" } });
  });
});
