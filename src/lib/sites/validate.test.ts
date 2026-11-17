import { describe, expect, it } from "vitest";
import { isPlaceholderSite, mapFieldValue, mapLink, maybeSameSite, pairKey, parseAsset, parseMaintenance, parseMap, parseSite, similarSites, siteKey } from "./validate";

const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

describe("siteKey / isPlaceholderSite", () => {
  it("ไม่สนช่องว่าง (รวมถึงเว้นวรรคกลางคำ) และตัวพิมพ์", () => {
    expect(siteKey("  สฟฟ.บุรีรัมย์   2 ")).toBe(siteKey("สฟฟ.บุรีรัมย์ 2"));
    expect(siteKey("Site A")).toBe(siteKey("site a"));
    expect(siteKey("สถานีไฟฟ้า ปิ่นทอง 1")).toBe(siteKey("สถานีไฟฟ้าปิ่นทอง 1"));
  });
  it("คำย่อ: สถานีไฟฟ้า/สฟ./สฟฟ., จังหวัด/จ., การไฟฟ้าส่วนภูมิภาค เขต n (ภาค…) = กฟX.n", () => {
    expect(siteKey("สถานีไฟฟ้าบุรีรัมย์ 2")).toBe(siteKey("สฟฟ.บุรีรัมย์ 2"));
    expect(siteKey("สฟ.บ้านโป่ง")).toBe(siteKey("สฟฟ. บ้านโป่ง"));
    expect(siteKey("ศูนย์ควบคุมการจ่ายไฟ การไฟฟ้าส่วนภูมิภาค เขต 1 (ภาคกลาง) จังหวัดพระนครศรีอยุธยา")).toBe(siteKey("ศูนย์ควบคุมการจ่ายไฟ กฟก.1 จ.พระนครศรีอยุธยา"));
    expect(siteKey("การไฟฟ้าส่วนภูมิภาค เขต 3 (ภาคตะวันออกเฉียงเหนือ)")).toBe("กฟฉ.3");
    expect(siteKey("สฟฟ.บุรีรัมย์ 1")).not.toBe(siteKey("สฟฟ.บุรีรัมย์ 2"));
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
    expect(parseAsset(form({ installedAt: "11/02/2569", name: "UPS 3 kVA", ownerType: "PEA", ownerName: " กฟฉ.3  นครราชสีมา " }))).toEqual({
      ok: true,
      data: { name: "UPS 3 kVA", detail: null, ownerType: "PEA", ownerCustomerId: null, ownerName: "กฟฉ.3 นครราชสีมา", installedAt: "2026-02-11" },
    });
    expect(parseAsset(form({ installedAt: "11/02/2569", name: "UPS", ownerType: "PEA" }))).toEqual({ ok: false, errors: { ownerName: "ระบุหน่วยงานของ กฟภ." } });
  });
  it("วันที่ติดตั้งต้องกรอกและเป็น วว/ดด/ปปปป พ.ศ.", () => {
    expect(parseAsset(form({ name: "UPS", ownerType: "PEA", ownerName: "ฝ่ายเทคนิค" }))).toEqual({ ok: false, errors: { installedAt: "ระบุวันที่ติดตั้งอุปกรณ์" } });
    const bad = parseAsset(form({ name: "UPS", ownerType: "PEA", ownerName: "ฝ่ายเทคนิค", installedAt: "31/02/2569" }));
    expect(bad.ok === false && bad.errors.installedAt).toBe("วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)");
  });
  it("คู่สัญญาต้องเลือกบริษัท", () => {
    expect(parseAsset(form({ installedAt: "11/02/2569", name: "Switch", ownerType: "CUSTOMER" }))).toEqual({ ok: false, errors: { ownerCustomerId: "เลือกคู่สัญญาที่เป็นเจ้าของ" } });
    const r = parseAsset(form({ installedAt: "11/02/2569", name: "Switch", ownerType: "CUSTOMER", ownerCustomerId: "c1", ownerName: "x" }));
    expect(r.ok && [r.data.ownerCustomerId, r.data.ownerName]).toEqual(["c1", null]);
  });
  it("อื่น ๆ ต้องกรอกชื่อเจ้าของ", () => {
    expect(parseAsset(form({ installedAt: "11/02/2569", name: "แบตเตอรี่", ownerType: "OTHER" })).ok).toBe(false);
    const r = parseAsset(form({ installedAt: "11/02/2569", name: "แบตเตอรี่", ownerType: "OTHER", ownerName: " หจก. ตัวอย่าง ", ownerCustomerId: "c1" }));
    expect(r.ok && [r.data.ownerName, r.data.ownerCustomerId]).toEqual(["หจก. ตัวอย่าง", null]);
  });
  it("ต้องมีชื่อและเจ้าของ", () => {
    expect(parseAsset(form({}))).toEqual({ ok: false, errors: { installedAt: "ระบุวันที่ติดตั้งอุปกรณ์", name: "ระบุชื่อทรัพย์สิน", ownerType: "เลือกเจ้าของทรัพย์สิน" } });
  });
});

describe("maybeSameSite", () => {
  const same = (a: string, b: string) => maybeSameSite(siteKey(a), siteKey(b));
  it("ชื่อหนึ่งมีคำ/เลขเพิ่ม = อาจเป็นที่เดียวกัน", () => {
    expect(same("สถานีไฟฟ้าบ้านใหม่", "สถานีไฟฟ้าบ้านใหม่ 1")).toBe(true);
    expect(same("สถานีไฟฟ้ารังสิตใต้ 1", "สถานีไฟฟ้ารังสิตใต้")).toBe(true);
    expect(same("การไฟฟ้าส่วนภูมิภาค เขต 1 (ภาคกลาง) จังหวัดพระนครศรีอยุธยา", "ศูนย์ควบคุมการจ่ายไฟ กฟก.1 จ.พระนครศรีอยุธยา")).toBe(true);
  });
  it("เลขสถานีต่างกัน / ชื่อเดียวกันอยู่แล้ว / ชื่อสั้นเกิน ไม่นับ", () => {
    expect(same("สถานีไฟฟ้าบ้านใหม่ 1", "สถานีไฟฟ้าบ้านใหม่ 2")).toBe(false);
    expect(same("สถานีไฟฟ้าบึง 1", "สถานีไฟฟ้าบึง 13")).toBe(false);
    expect(same("สถานีไฟฟ้า ปิ่นทอง 1", "สถานีไฟฟ้าปิ่นทอง 1")).toBe(false);
    expect(same("สฟฟ.บึง", "สถานีไฟฟ้าบึงกาฬ")).toBe(false);
  });
});

describe("similarSites", () => {
  const s = (id: string, ...names: string[]) => ({ id, name: names[0], keys: names.map(siteKey) });
  it("จับคู่ทั้งชื่อหลักและชื่ออื่น ยกเว้นคู่ที่ยืนยันว่าไม่ใช่", () => {
    const sites = [s("a", "สถานีไฟฟ้าบ้านใหม่"), s("b", "สถานีไฟฟ้าบ้านใหม่ 1"), s("c", "สถานีไฟฟ้าบ้านใหม่ 2"), s("d", "สฟฟ.อื่น", "สถานีไฟฟ้ารังสิตใต้"), s("e", "สถานีไฟฟ้ารังสิตใต้ 1")];
    const m = similarSites(sites, new Set());
    expect(m.get("a")?.map((x) => x.id)).toEqual(["b", "c"]);
    expect(m.get("b")?.map((x) => x.id)).toEqual(["a"]);
    expect(m.get("e")?.map((x) => x.id)).toEqual(["d"]);
    expect(similarSites(sites, new Set([pairKey("b", "a")])).get("b")).toBeUndefined();
  });
});
