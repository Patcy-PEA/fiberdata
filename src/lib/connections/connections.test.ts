import { describe, expect, it } from "vitest";
import { SERVICE_COLUMNS, UNIT_OF } from "./columns";
import { canMakeQuotation, canManageConnection } from "./permissions";
import { toQuotationDraft } from "./to-quotation";
import { emptyConnection, emptyConnectionLine, groupByService, parseConnection, type ConnectionDraft } from "./validate";

const PNG = `data:image/png;base64,${"A".repeat(400)}`;

const filled = (over: Partial<ConnectionDraft> = {}): ConnectionDraft => ({
  ...emptyConnection("2026-12-15"),
  regionId: "r3",
  provinceName: "นครราชสีมา",
  siteName: "สถานีไฟฟ้า ตัวอย่าง",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  repName: "ผู้แทน",
  repPhone: "081-000-0000",
  visitDate: "2026-12-20",
  certified: true,
  lines: [{ ...emptyConnectionLine("DARK_FIBER"), origin: "สถานี ก", destination: "สถานี ข", quantity: "2", distanceKm: "12.5", identifiers: "1-2" }],
  ...over,
});

describe("parseConnection", () => {
  it("แนบไฟล์แล้วส่งได้โดยไม่ต้องมีรายการบริการ/จังหวัด/ผู้แทน/ติ๊กรับรอง — แต่ต้องมีเขตและบริษัท", () => {
    const bare: ConnectionDraft = { ...emptyConnection("2026-12-15"), regionId: "r1", companyName: "บริษัททดสอบ จำกัด" };
    expect(parseConnection(bare, "send").ok).toBe(false);
    const withFile = parseConnection(bare, "send", { hasFile: true });
    expect(withFile.ok).toBe(true);
    if (withFile.ok) expect(withFile.data.lines).toEqual([]);
    const noCompany = parseConnection({ ...bare, companyName: "" }, "send", { hasFile: true });
    expect(noCompany.ok).toBe(false);
  });

  it("ส่งให้ กบท. ได้เมื่อกรอกครบ", () => {
    const r = parseConnection(filled(), "send");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.lines[0]).toMatchObject({ serviceType: "DARK_FIBER", quantity: "2", quantityUnit: "CORE", distanceKm: "12.5", identifiers: "1-2" });
      expect(r.data.visitDate).toBe("2026-12-20");
    }
  });

  it("ส่ง: ไม่มีรายการ ไม่ติ๊กรับรอง ไม่มีวันที่เข้าพื้นที่ → บอกทุกช่องที่ขาด", () => {
    const r = parseConnection(filled({ lines: [], certified: false, visitDate: "" }), "send");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual(expect.arrayContaining(["lines", "certified", "visitDate"]));
  });

  it("ส่ง: แถวที่จำนวนไม่ใช่ตัวเลขบวก/ไม่มีต้นทาง ถูกชี้ตามแถว", () => {
    const bad = { ...emptyConnectionLine("BANDWIDTH"), origin: "", quantity: "0" };
    const r = parseConnection(filled({ lines: [bad] }), "send");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors["lines.0.origin"] && r.errors["lines.0.quantity"]).toBeTruthy();
  });

  it("ร่าง: บันทึกได้แม้ยังกรอกไม่ครบ ขอแค่เขตและชื่อบริษัท", () => {
    expect(parseConnection({ ...emptyConnection("2026-12-15"), regionId: "r3", companyName: "บริษัท ก" }, "draft").ok).toBe(true);
    expect(parseConnection({ ...emptyConnection("2026-12-15"), companyName: "บริษัท ก" }, "draft").ok).toBe(false);
    expect(parseConnection({ ...emptyConnection("2026-12-15"), regionId: "r3" }, "draft").ok).toBe(false);
  });

  it("ร่าง: แถวว่างทั้งแถวถูกทิ้ง ไม่ถือเป็นข้อผิดพลาด", () => {
    const r = parseConnection(filled({ lines: [emptyConnectionLine("SITE"), ...filled().lines] }), "draft");
    expect(r.ok && r.data.lines.length).toBe(1);
  });

  it("ลายเซ็น: รับ PNG/JPEG เท่านั้น และไม่ใหญ่เกิน", () => {
    expect(parseConnection(filled({ peaSignature: { dataUrl: PNG, clear: false } }), "send").ok).toBe(true);
    const wrongType = parseConnection(filled({ peaSignature: { dataUrl: "data:image/svg+xml;base64,AAAA", clear: false } }), "send");
    expect(!wrongType.ok && wrongType.errors.peaSignature).toBeTruthy();
    const huge = parseConnection(filled({ companySignature: { dataUrl: `data:image/png;base64,${"A".repeat(1_000_000)}`, clear: false } }), "send");
    expect(!huge.ok && huge.errors.companySignature).toBeTruthy();
  });

  it("วันที่ที่ไม่ใช่ YYYY-MM-DD ถูกปฏิเสธ", () => {
    const r = parseConnection(filled({ visitDate: "20/12/2569" }), "send");
    expect(!r.ok && r.errors.visitDate).toBeTruthy();
  });
});

describe("groupByService", () => {
  it("จัดกลุ่มตามประเภทบริการเรียงตามลำดับมาตรฐาน คงเลขแถวเดิม และไม่มีกลุ่มว่าง", () => {
    const lines = [emptyConnectionLine("BANDWIDTH"), emptyConnectionLine("DARK_FIBER"), emptyConnectionLine("BANDWIDTH")];
    const g = groupByService(lines);
    expect(g.map((x) => x.serviceType)).toEqual(["DARK_FIBER", "BANDWIDTH"]);
    expect(g[1].items.map((x) => x.index)).toEqual([0, 2]);
  });
});

describe("คอลัมน์ต่อบริการ", () => {
  it("ทุกบริการมีหน่วยและคอลัมน์ ต้นทาง/จำนวน เสมอ; Dark Fiber มีระยะทาง+หมายเลข core; Bandwidth มีหมายเลข port", () => {
    for (const k of Object.keys(UNIT_OF) as (keyof typeof UNIT_OF)[]) {
      const keys = SERVICE_COLUMNS[k].map((c) => c.key);
      expect(keys).toContain("origin");
      expect(keys).toContain("quantity");
    }
    expect(SERVICE_COLUMNS.DARK_FIBER.map((c) => c.key)).toEqual(expect.arrayContaining(["distanceKm", "identifiers"]));
    expect(SERVICE_COLUMNS.BANDWIDTH.map((c) => c.key)).toEqual(expect.arrayContaining(["circuitCount", "identifiers"]));
  });
});

describe("toQuotationDraft", () => {
  it("เติมบริษัท 1 ระยะ รายการตามใบยืนยัน และรวมหมายเลข core ไว้ในหมายเหตุ", () => {
    const parsed = parseConnection(filled({ customerId: "c1", lines: [{ ...filled().lines[0], note: "ใช้เส้นหลัก" }] }), "send");
    if (!parsed.ok) throw new Error("ต้อง parse ผ่าน");
    const q = toQuotationDraft(parsed.data);
    expect(q.customerId).toBe("c1");
    expect(q.phases).toHaveLength(1);
    expect(q.phases[0].lines[0]).toMatchObject({ serviceType: "DARK_FIBER", origin: "สถานี ก", destination: "สถานี ข", quantity: "2", distanceKm: "12.5", sharedWith: [] });
    expect(q.phases[0].lines[0].note).toBe("หมายเลข: 1-2 · ใช้เส้นหลัก");
  });

  it("บริษัทที่พิมพ์ชื่อใหม่ (ไม่มี customerId) → customerId ว่าง ไม่พัง", () => {
    const parsed = parseConnection(filled({ customerId: "" }), "send");
    if (!parsed.ok) throw new Error("ต้อง parse ผ่าน");
    expect(toQuotationDraft(parsed.data).customerId).toBe("");
  });
});

describe("permissions", () => {
  it("กบท. และ กบข./กดส. จัดการได้ ผู้บริหารดูอย่างเดียว; สร้างใบเสนอได้เฉพาะ กบท.", () => {
    expect(canManageConnection({ role: "KBT" })).toBe(true);
    expect(canManageConnection({ role: "TECH" })).toBe(true);
    expect(canManageConnection({ role: "EXEC" })).toBe(false);
    expect(canMakeQuotation({ role: "KBT" })).toBe(true);
    expect(canMakeQuotation({ role: "TECH" })).toBe(false);
  });
});
