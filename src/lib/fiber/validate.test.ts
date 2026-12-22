import { describe, expect, it } from "vitest";
import { parseCoreNumbers, parseCoreStatus, parseDocTitle, parseOtdr, parseSegment } from "./validate";

const src = (o: Record<string, string>) => ({ get: (k: string) => o[k] });
const base = { nodeA: "  จุดตัวอย่าง  ก ", nodeB: "จุดตัวอย่าง ข", totalCores: "24", distanceKm: "10.347" };

describe("parseSegment", () => {
  it("ค่าที่ถูกต้อง: ตัดช่องว่าง ค่าว่างเป็น null ระยะทางเก็บเป็น string", () => {
    expect(parseSegment(src({ ...base, cableType: "ADSS", fiberStandard: "G.652D", province: "บุรีรัมย์", note: " หมายเหตุ " }))).toEqual({
      ok: true,
      data: {
        nodeA: "จุดตัวอย่าง ก",
        nodeB: "จุดตัวอย่าง ข",
        cableType: "ADSS",
        fiberStandard: "G.652D",
        totalCores: 24,
        distanceKm: "10.347",
        regionId: null,
        province: "บุรีรัมย์",
        district: null,
        note: "หมายเหตุ",
      },
    });
  });
  it("ระยะทางรับจุลภาคคั่นหลักพัน และ 0 (ยังไม่มีข้อมูลจริง)", () => {
    const a = parseSegment(src({ ...base, distanceKm: "1,234.5" }));
    expect(a.ok && a.data.distanceKm).toBe("1234.5");
    expect(parseSegment(src({ ...base, distanceKm: "0" })).ok).toBe(true);
  });
  it("ข้อผิดพลาด: ไม่ระบุจุด / จุดซ้ำกัน / ชนิดสาย / จำนวน core / ระยะทาง", () => {
    const r = parseSegment(src({ nodeA: "", nodeB: "", totalCores: "0", distanceKm: "1.2345", cableType: "XYZ" }));
    expect(r).toMatchObject({ ok: false, errors: { nodeA: expect.any(String), nodeB: expect.any(String), totalCores: expect.any(String), distanceKm: expect.any(String), cableType: expect.any(String) } });
    expect(parseSegment(src({ ...base, nodeB: "จุดตัวอย่าง  ก" }))).toMatchObject({ ok: false, errors: { nodeB: "ปลายทางต้องไม่ซ้ำกับต้นทาง" } });
    expect(parseSegment(src({ ...base, totalCores: "289" })).ok).toBe(false);
    expect(parseSegment(src({ ...base, totalCores: "24.5" })).ok).toBe(false);
    expect(parseSegment(src({ ...base, distanceKm: "-1" })).ok).toBe(false);
  });
});

describe("parseCoreStatus", () => {
  it("รับเฉพาะสถานะที่ กบท. ตั้งเองได้", () => {
    expect(parseCoreStatus(src({ status: "IN_USE", statusReason: "x" })).ok).toBe(false);
    expect(parseCoreStatus(src({ status: "PENDING", statusReason: "x" })).ok).toBe(false);
    expect(parseCoreStatus(src({})).ok).toBe(false);
  });
  it("จอง: ตั้งเองไม่ได้อีก (จองผ่านหน้าการจองเท่านั้น)", () => {
    expect(parseCoreStatus(src({ status: "RESERVED", statusReason: "จองให้งานทดสอบ" }))).toEqual({ ok: false, errors: { status: "กรุณาเลือกสถานะ" } });
  });
  it("ว่าง: ไม่ต้องมีเหตุผล และล้างเหตุผล/ผู้ใช้ที่ส่งมา", () => {
    expect(parseCoreStatus(src({ status: "FREE", statusReason: "เดิม", usedBy: "เดิม", usedSince: "11/02/2569" }))).toEqual({ ok: true, data: { status: "FREE", statusReason: null, usedBy: null, usedSince: null } });
  });
  it("ชำรุด: บังคับเหตุผล ไม่เก็บผู้ใช้", () => {
    expect(parseCoreStatus(src({ status: "FAULTY", statusReason: " " }))).toMatchObject({ ok: false, errors: { statusReason: "กรุณาระบุเหตุผล" } });
    expect(parseCoreStatus(src({ status: "FAULTY", statusReason: "สายขาดช่วงเสาที่ 12", usedBy: "x", usedSince: "11/02/2569" }))).toEqual({ ok: true, data: { status: "FAULTY", statusReason: "สายขาดช่วงเสาที่ 12", usedBy: null, usedSince: null } });
    expect(parseCoreStatus(src({ status: "FAULTY", statusReason: "ก".repeat(501) })).ok).toBe(false);
  });
  it("กฟภ.ใช้เอง: บังคับทั้งผู้ใช้และเหตุผล", () => {
    expect(parseCoreStatus(src({ status: "PEA_INTERNAL", statusReason: "SCADA" }))).toMatchObject({ ok: false, errors: { usedBy: expect.any(String) } });
    expect(parseCoreStatus(src({ status: "PEA_INTERNAL", usedBy: "กฟจ.ตัวอย่าง", usedSince: "11/02/2569" }))).toMatchObject({ ok: false, errors: { statusReason: expect.any(String) } });
    expect(parseCoreStatus(src({ status: "PEA_INTERNAL", usedBy: "กฟจ.ตัวอย่าง", statusReason: "สื่อสาร SCADA" }))).toMatchObject({ ok: false, errors: { usedSince: expect.any(String) } });
    expect(parseCoreStatus(src({ status: "PEA_INTERNAL", usedBy: " กฟจ.ตัวอย่าง ", statusReason: "สื่อสาร SCADA", usedSince: "11/02/2569" }))).toEqual({
      ok: true,
      data: { status: "PEA_INTERNAL", statusReason: "สื่อสาร SCADA", usedBy: "กฟจ.ตัวอย่าง", usedSince: expect.any(Date) },
    });
  });
  it("กฟภ.ใช้เอง: วันที่ใช้งานต้องเป็นวันที่ พ.ศ. ที่ถูกต้อง", () => {
    const base = { status: "PEA_INTERNAL", usedBy: "กฟจ.ตัวอย่าง", statusReason: "สื่อสาร SCADA" };
    expect(parseCoreStatus(src({ ...base, usedSince: "31/02/2569" }))).toMatchObject({ ok: false, errors: { usedSince: expect.any(String) } });
    expect(parseCoreStatus(src({ ...base, usedSince: "" }))).toMatchObject({ ok: false, errors: { usedSince: expect.any(String) } });
  });
});

describe("parseCoreNumbers", () => {
  it('รูปแบบในสัญญา "4, 11" และ "12, 14, 16, 19"', () => {
    expect(parseCoreNumbers("4, 11")).toEqual([4, 11]);
    expect(parseCoreNumbers("12, 14, 16, 19")).toEqual([12, 14, 16, 19]);
  });
  it("ช่วง เว้นวรรค เรียงและตัดซ้ำ; ว่าง = []", () => {
    expect(parseCoreNumbers("16-19 12 14,12")).toEqual([12, 14, 16, 17, 18, 19]);
    expect(parseCoreNumbers("  ")).toEqual([]);
  });
  it("รูปแบบผิด → null", () => {
    expect(parseCoreNumbers("4, ก")).toBeNull();
    expect(parseCoreNumbers("0")).toBeNull();
    expect(parseCoreNumbers("9-4")).toBeNull();
    expect(parseCoreNumbers("1.5")).toBeNull();
  });
});

describe("parseOtdr", () => {
  const today = "2026-11-12";
  const f = (o: Partial<{ measuredAt: string; cores: string[]; dbs: string[] }>) => ({ measuredAt: "01/11/2569", cores: [], dbs: [], ...o });
  it("วันที่ พ.ศ. → ค.ศ.; ค่า Loss ไม่บังคับ; แถวว่างถูกข้าม", () => {
    expect(parseOtdr(f({}), today, 24)).toEqual({ ok: true, data: { measuredAt: "2026-11-01", losses: [] } });
    expect(parseOtdr(f({ cores: ["4", "", "11"], dbs: ["3.25", "", "0.5"] }), today, 24)).toEqual({
      ok: true,
      data: { measuredAt: "2026-11-01", losses: [{ coreNumber: 4, lossDb: "3.25" }, { coreNumber: 11, lossDb: "0.5" }] },
    });
  });
  it("ข้อผิดพลาด: วันที่อนาคต/รูปแบบผิด, core นอกช่วง, ค่า loss ผิด, core ซ้ำ (ราย path losses.i)", () => {
    expect(parseOtdr(f({ measuredAt: "13/11/2569" }), today, 24)).toMatchObject({ ok: false, errors: { measuredAt: "วันที่ทดสอบต้องไม่เกินวันนี้" } });
    expect(parseOtdr(f({ measuredAt: "2026-11-01" }), today, 24).ok).toBe(false);
    expect(parseOtdr(f({ measuredAt: "" }), today, 24)).toMatchObject({ ok: false, errors: { measuredAt: "กรุณาระบุวันที่ทดสอบ" } });
    expect(parseOtdr(f({ cores: ["25"], dbs: ["1"] }), today, 24)).toMatchObject({ ok: false, errors: { "losses.0": expect.any(String) } });
    expect(parseOtdr(f({ cores: ["4"], dbs: ["3.255"] }), today, 24)).toMatchObject({ ok: false, errors: { "losses.0": expect.any(String) } });
    expect(parseOtdr(f({ cores: ["4"], dbs: [""] }), today, 24).ok).toBe(false);
    expect(parseOtdr(f({ cores: ["4", "4"], dbs: ["1", "2"] }), today, 24)).toMatchObject({ ok: false, errors: { "losses.1": "core 4 ซ้ำ" } });
  });
});

describe("parseDocTitle", () => {
  it("ไม่บังคับ ยาวไม่เกิน 200", () => {
    expect(parseDocTitle(src({}))).toEqual({ ok: true, data: { title: null } });
    expect(parseDocTitle(src({ title: " รูปเสา  ต้นที่ 12 " }))).toEqual({ ok: true, data: { title: "รูปเสา ต้นที่ 12" } });
    expect(parseDocTitle(src({ title: "ก".repeat(201) })).ok).toBe(false);
  });
});
