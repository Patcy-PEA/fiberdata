import { describe, expect, it } from "vitest";
import { parseCoreNumbers, parseCoreStatus, parseLoss, parseSegment } from "./validate";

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
    expect(parseCoreStatus(src({ status: "RESERVED" }))).toEqual({ ok: true, data: { status: "RESERVED" } });
    expect(parseCoreStatus(src({ status: "FREE" })).ok).toBe(true);
    expect(parseCoreStatus(src({ status: "IN_USE" })).ok).toBe(false);
    expect(parseCoreStatus(src({ status: "PENDING" })).ok).toBe(false);
    expect(parseCoreStatus(src({})).ok).toBe(false);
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

describe("parseLoss", () => {
  const today = "2026-11-12";
  it("วันที่ พ.ศ. → ค.ศ., ค่า loss เก็บเป็น string", () => {
    expect(parseLoss(src({ coreNumber: "4", measuredAt: "01/11/2569", lossDb: "3.25" }), today)).toEqual({ ok: true, data: { coreNumber: 4, measuredAt: "2026-11-01", lossDb: "3.25" } });
  });
  it("ข้อผิดพลาด: วันที่อนาคต / รูปแบบวันที่ / ค่า loss / ไม่เลือก core", () => {
    expect(parseLoss(src({ coreNumber: "4", measuredAt: "13/11/2569", lossDb: "3" }), today)).toMatchObject({ ok: false, errors: { measuredAt: "วันที่ทดสอบต้องไม่เกินวันนี้" } });
    expect(parseLoss(src({ coreNumber: "4", measuredAt: "2026-11-01", lossDb: "3" }), today).ok).toBe(false);
    expect(parseLoss(src({ coreNumber: "4", measuredAt: "01/11/2569", lossDb: "-1" }), today).ok).toBe(false);
    expect(parseLoss(src({ coreNumber: "4", measuredAt: "01/11/2569", lossDb: "3.255" }), today).ok).toBe(false);
    expect(parseLoss(src({ measuredAt: "01/11/2569", lossDb: "3" }), today)).toMatchObject({ ok: false, errors: { coreNumber: expect.any(String) } });
  });
});
