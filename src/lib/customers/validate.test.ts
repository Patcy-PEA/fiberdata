import { describe, expect, it } from "vitest";
import { formatTaxId, normalizeTaxId, parseContact, parseCustomer } from "./validate";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("normalizeTaxId / formatTaxId", () => {
  it("รับแบบมีขีด/ช่องว่าง เก็บเป็นตัวเลข 13 หลัก", () => {
    expect(normalizeTaxId("0-1055-12345-67-8")).toBe("0105512345678");
    expect(normalizeTaxId(" 0105512345678 ")).toBe("0105512345678");
  });
  it("ปฏิเสธที่ไม่ใช่ 13 หลัก", () => {
    expect(normalizeTaxId("12345")).toBeNull();
    expect(normalizeTaxId("01055123456789")).toBeNull();
    expect(normalizeTaxId("010551234567x")).toBeNull();
  });
  it("แสดงเป็นกลุ่ม", () => {
    expect(formatTaxId("0105512345678")).toBe("0-1055-12345-67-8");
    expect(formatTaxId(null)).toBe("—");
  });
});

describe("parseCustomer", () => {
  it("ข้อมูลครบ → ตัดช่องว่าง ค่าว่างเป็น null", () => {
    const r = parseCustomer(form({ companyName: "  บริษัท  ตัวอย่าง จำกัด ", taxId: "", customerGroup: "", address: "  ", regionId: "", provinceId: "" }));
    expect(r).toEqual({
      ok: true,
      data: { companyName: "บริษัท ตัวอย่าง จำกัด", taxId: null, customerGroup: null, address: null, regionId: null, provinceId: null },
    });
  });
  it("รับเขต/จังหวัด และไม่มีช่องสถานะ (คำนวณจากสัญญา)", () => {
    const r = parseCustomer(form({ companyName: "บริษัท ตัวอย่าง จำกัด", customerGroup: "VSPP", regionId: "r1", provinceId: "p1", status: "INACTIVE" }));
    expect(r.ok && r.data).toEqual({ companyName: "บริษัท ตัวอย่าง จำกัด", taxId: null, customerGroup: "VSPP", address: null, regionId: "r1", provinceId: "p1" });
  });
  it("รวมข้อผิดพลาดหลายช่อง", () => {
    const r = parseCustomer(form({ companyName: "", taxId: "123", customerGroup: "XX" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["companyName", "customerGroup", "taxId"]);
  });
});

describe("parseContact", () => {
  it("ข้อมูลถูกต้อง → อีเมลตัวเล็ก", () => {
    const r = parseContact(form({ name: "ผู้ประสานงาน ตัวอย่าง", role: "SIGNATORY", phone: "02-123-4567 ต่อ 12", email: "Contact@Example.com" }));
    expect(r).toEqual({ ok: true, data: { name: "ผู้ประสานงาน ตัวอย่าง", role: "SIGNATORY", phone: "02-123-4567 ต่อ 12", email: "contact@example.com" } });
  });
  it("ต้องมีชื่อและบทบาท ตรวจอีเมล/เบอร์", () => {
    const r = parseContact(form({ name: "", role: "", phone: "abc", email: "x@" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["email", "name", "phone", "role"]);
  });
});
