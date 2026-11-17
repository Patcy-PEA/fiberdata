import { describe, expect, it } from "vitest";
import { isPlaceholderSite, mapFieldValue, mapLink, parseAsset, parseMaintenance, parseMap, parseSite, siteKey } from "./validate";

const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

describe("siteKey / isPlaceholderSite", () => {
  it("ไม่สนช่องว่างซ้อนและตัวพิมพ์", () => {
    expect(siteKey("  สฟฟ.บุรีรัมย์   2 ")).toBe(siteKey("สฟฟ.บุรีรัมย์ 2"));
    expect(siteKey("Site A")).toBe(siteKey("site a"));
  });
  it("ชื่อในวงเล็บ / ว่าง = ยังไม่รู้ชื่อสถานที่", () => {
    expect(isPlaceholderSite("(ยังไม่ได้นำเข้า)")).toBe(true);
    expect(isPlaceholderSite("  ")).toBe(true);
    expect(isPlaceholderSite("สฟฟ.บุรีรัมย์ 2 (อาคารใหม่)")).toBe(false);
  });
});

describe("parseMap", () => {
  it("ว่าง → ไม่มีแผนที่", () => {
    expect(parseMap("")).toEqual({ ok: true, data: { mapUrl: null, latitude: null, longitude: null } });
  });
  it("พิกัด lat, lng", () => {
    expect(parseMap(" 14.9930 , 103.1029 ")).toEqual({ ok: true, data: { mapUrl: null, latitude: "14.993", longitude: "103.1029" } });
  });
  it("พิกัดเกินช่วง", () => {
    expect(parseMap("95, 100").ok).toBe(false);
  });
  it("ลิงก์ Google Maps แบบ /@lat,lng ดึงพิกัด", () => {
    const r = parseMap("https://www.google.com/maps/place/x/@14.9930123,103.1029456,17z");
    expect(r).toEqual({ ok: true, data: { mapUrl: "https://www.google.com/maps/place/x/@14.9930123,103.1029456,17z", latitude: "14.993012", longitude: "103.102946" } });
  });
  it("ลิงก์ ?q=lat,lng", () => {
    const r = parseMap("https://maps.google.com/?q=14.99,103.10");
    expect(r.ok && r.data.latitude).toBe("14.99");
  });
  it("ลิงก์สั้นเก็บไว้ แต่ไม่มีพิกัด", () => {
    expect(parseMap("https://maps.app.goo.gl/AbCd123")).toEqual({ ok: true, data: { mapUrl: "https://maps.app.goo.gl/AbCd123", latitude: null, longitude: null } });
  });
  it("ไม่รับลิงก์เว็บอื่นหรือ javascript:", () => {
    expect(parseMap("https://example.com/map").ok).toBe(false);
    expect(parseMap("javascript:alert(1)").ok).toBe(false);
    expect(parseMap("แถวตลาด").ok).toBe(false);
  });
});

describe("mapLink / mapFieldValue", () => {
  it("ใช้ลิงก์ที่วางไว้ก่อน ไม่มีค่อยสร้างจากพิกัด", () => {
    expect(mapLink({ mapUrl: "https://maps.app.goo.gl/x", latitude: "1", longitude: "2" })).toBe("https://maps.app.goo.gl/x");
    expect(mapLink({ mapUrl: null, latitude: "14.99", longitude: "103.1" })).toBe("https://www.google.com/maps/search/?api=1&query=14.99,103.1");
    expect(mapLink({ mapUrl: null, latitude: null, longitude: null })).toBeNull();
  });
  it("ค่าในฟอร์ม", () => {
    expect(mapFieldValue({ mapUrl: null, latitude: "14.99", longitude: "103.1" })).toBe("14.99, 103.1");
  });
});

describe("parseSite", () => {
  it("ต้องมีชื่อ และไม่ใช่ชื่อในวงเล็บ", () => {
    expect(parseSite(form({}))).toEqual({ ok: false, errors: { name: "ระบุชื่อสถานที่" } });
    expect(parseSite(form({ name: "(ยังไม่ได้นำเข้า)" })).ok).toBe(false);
  });
  it("แปลงค่าว่างเป็น null และรวมผลแผนที่", () => {
    expect(parseSite(form({ name: " สฟฟ.ตัวอย่าง  1 ", province: "บุรีรัมย์", map: "14.99, 103.1" }))).toEqual({
      ok: true,
      data: { name: "สฟฟ.ตัวอย่าง 1", regionId: null, province: "บุรีรัมย์", district: null, mapUrl: null, latitude: "14.99", longitude: "103.1" },
    });
  });
  it("แผนที่ผิดแจ้งที่ช่อง map", () => {
    const r = parseSite(form({ name: "ก", map: "xx" }));
    expect(r.ok === false && r.errors.map).toBeTruthy();
  });
});

describe("parseMaintenance", () => {
  it("เก็บการขึ้นบรรทัดใหม่ ว่าง = null", () => {
    expect(parseMaintenance(form({ maintenanceNote: " บรรทัด 1\r\nบรรทัด 2 " }))).toEqual({ ok: true, data: { maintenanceNote: "บรรทัด 1\nบรรทัด 2" } });
    expect(parseMaintenance(form({ maintenanceNote: "  " }))).toEqual({ ok: true, data: { maintenanceNote: null } });
  });
  it("ยาวเกิน", () => {
    expect(parseMaintenance(form({ maintenanceNote: "ก".repeat(4001) })).ok).toBe(false);
  });
});

describe("parseAsset", () => {
  it("กฟภ. ไม่ต้องระบุชื่อเจ้าของ", () => {
    expect(parseAsset(form({ name: "UPS 3 kVA", ownerType: "PEA", ownerName: "ไม่ใช้" }))).toEqual({
      ok: true,
      data: { name: "UPS 3 kVA", detail: null, ownerType: "PEA", ownerCustomerId: null, ownerName: null },
    });
  });
  it("คู่สัญญาต้องเลือกบริษัท", () => {
    expect(parseAsset(form({ name: "Switch", ownerType: "CUSTOMER" }))).toEqual({ ok: false, errors: { ownerCustomerId: "เลือกคู่สัญญาที่เป็นเจ้าของ" } });
    const r = parseAsset(form({ name: "Switch", ownerType: "CUSTOMER", ownerCustomerId: "c1", ownerName: "x" }));
    expect(r.ok && [r.data.ownerCustomerId, r.data.ownerName]).toEqual(["c1", null]);
  });
  it("อื่น ๆ ต้องกรอกชื่อเจ้าของ", () => {
    expect(parseAsset(form({ name: "แบตเตอรี่", ownerType: "OTHER" })).ok).toBe(false);
    const r = parseAsset(form({ name: "แบตเตอรี่", ownerType: "OTHER", ownerName: " หจก. ตัวอย่าง ", ownerCustomerId: "c1" }));
    expect(r.ok && [r.data.ownerName, r.data.ownerCustomerId]).toEqual(["หจก. ตัวอย่าง", null]);
  });
  it("ต้องมีชื่อและเจ้าของ", () => {
    expect(parseAsset(form({}))).toEqual({ ok: false, errors: { name: "ระบุชื่อทรัพย์สิน", ownerType: "เลือกเจ้าของทรัพย์สิน" } });
  });
});
