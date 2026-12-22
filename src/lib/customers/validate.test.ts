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
    const r = parseCustomer(form({ companyName: "  บริษัท  ตัวอย่าง จำกัด ", taxId: "", customerGroup: "", address: "  ", regionIds: "", provinceIds: "" }));
    expect(r).toEqual({
      ok: true,
      data: { companyName: "บริษัท ตัวอย่าง จำกัด", taxId: null, customerGroup: null, address: null, regionIds: [], provinceIds: [] },
    });
  });
  it("รับเขต/จังหวัด และไม่มีช่องสถานะ (คำนวณจากสัญญา)", () => {
    const r = parseCustomer(form({ companyName: "บริษัท ตัวอย่าง จำกัด", customerGroup: "VSPP", regionIds: "r1", provinceIds: "p1", status: "INACTIVE" }));
    expect(r.ok && r.data).toEqual({ companyName: "บริษัท ตัวอย่าง จำกัด", taxId: null, customerGroup: "VSPP", address: null, regionIds: ["r1"], provinceIds: ["p1"] });
  });
  it("เขต/จังหวัดหลายค่า (ช่องซ้ำ) ตัดค่าว่างและค่าซ้ำ", () => {
    const f = new FormData();
    f.set("companyName", "บริษัท ตัวอย่าง จำกัด");
    for (const id of ["r1", "r2", "", "r1"]) f.append("regionIds", id);
    for (const id of ["p1", "p2"]) f.append("provinceIds", id);
    const r = parseCustomer(f);
    expect(r.ok && [r.data.regionIds, r.data.provinceIds]).toEqual([["r1", "r2"], ["p1", "p2"]]);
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
