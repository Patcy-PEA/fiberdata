import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { buildConnectionDoc, type ConnectionForDoc } from "./document";

vi.mock("server-only", () => ({}));
const { connectionPdf } = await import("./pdf");
const { connectionDocx } = await import("./docx");

// PNG 1x1 โปร่งใส
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const lines: ConnectionForDoc["lines"] = Array.from({ length: 14 }, (_, i) => ({
  lineNo: i + 1,
  serviceType: i % 2 ? "BANDWIDTH" : "DARK_FIBER",
  cableType: i % 2 ? null : "ADSS",
  origin: `สถานีต้นทาง ${i + 1}`,
  destination: `สถานีปลายทาง ${i + 1}`,
  quantity: "2",
  quantityUnit: i % 2 ? "MBPS" : "CORE",
  distanceKm: i % 2 ? null : "10.5",
  circuitCount: i % 2 ? 1 : null,
  identifiers: "1-2",
  note: null,
}));
const sample: ConnectionForDoc = {
  regionCode: "กฟฉ.3",
  provinceName: "นครราชสีมา",
  siteName: "สถานีไฟฟ้า ตัวอย่าง",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  repName: "ผู้แทน",
  repPhone: "081",
  visitDate: "2026-12-20",
  preparedDate: "2026-12-15",
  sentAt: "2026-12-16T03:00:00Z",
  certified: true,
  lines,
  pea: { name: "นาย ก", position: "วิศวกร", division: "", date: "2026-12-15", signature: { data: PNG, type: "png" } },
  company: { name: "นาย ข", position: "ผู้จัดการ", division: "", date: null, signature: null },
};

describe("ส่งออกใบยืนยันการเชื่อมต่อ", () => {
  it("PDF: ฟอร์มเปล่าและใบจริง (มีลายเซ็นภาพ รายการเยอะต่อหน้า) สร้างได้", async () => {
    for (const d of [buildConnectionDoc(null), buildConnectionDoc(sample)]) {
      const buf = await connectionPdf(d);
      expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    }
  });

  it("Word: เป็น zip ที่มีข้อความหัวเรื่อง ชื่อบริษัท และรูปลายเซ็น", async () => {
    const buf = await connectionDocx(buildConnectionDoc(sample));
    const zip = await JSZip.loadAsync(buf);
    const xml = (await zip.file("word/document.xml")!.async("string")).replace(/\u200b/g, "");
    expect(xml).toContain("แบบฟอร์มยืนยันการเชื่อมต่อระบบสื่อสารของ กฟภ.");
    expect(xml).toContain("บริษัท ตัวอย่าง จำกัด");
    expect(xml).toContain("1. เส้นใยแก้วนำแสง");
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/"))).toBe(true);
    expect((await connectionDocx(buildConnectionDoc(null))).subarray(0, 2).toString()).toBe("PK");
  });
});
