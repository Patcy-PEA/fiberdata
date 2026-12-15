import { describe, expect, it } from "vitest";
import { buildConnectionDoc, TABLE_WIDTH, longDateTh, type ConnectionForDoc } from "./document";

const sample: ConnectionForDoc = {
  regionCode: "กฟฉ.3",
  provinceName: "นครราชสีมา",
  siteName: "สถานีไฟฟ้า ตัวอย่าง",
  companyName: "บริษัท ตัวอย่าง จำกัด",
  repName: "ผู้แทน",
  repPhone: "081",
  visitDate: "2026-12-20",
  preparedDate: "2026-12-15",
  sentAt: null,
  certified: true,
  lines: [
    { lineNo: 1, serviceType: "BANDWIDTH", cableType: null, origin: "A", destination: "B", quantity: "100.00", quantityUnit: "MBPS", distanceKm: null, circuitCount: 2, identifiers: "Gi0/1", note: null },
    { lineNo: 2, serviceType: "DARK_FIBER", cableType: "ADSS", origin: "ก", destination: "ข", quantity: "2.00", quantityUnit: "CORE", distanceKm: "12.500", circuitCount: null, identifiers: "1-2", note: null },
  ],
  pea: { name: "นาย ก", position: "วิศวกร", date: "2026-12-15", signature: null },
  company: { name: "", position: "", date: null, signature: null },
};

describe("buildConnectionDoc", () => {
  it("ฟอร์มเปล่า: ทุกบริการมีตารางประเภทละ 2 แถวว่าง และช่องกรอกเป็นเส้นปะ", () => {
    const d = buildConnectionDoc(null);
    expect(d.tables).toHaveLength(7);
    expect(d.tables.every((t) => t.rows.length === 2 && t.rows.every((r) => r.slice(1).every((x) => x === "")))).toBe(true);
    expect(d.sections[0].rows[0].value).toContain("…");
    expect(d.certify.checked).toBe(false);
  });

  it("ใบจริง: มีเฉพาะบริการที่ใช้ เรียงมาตรฐาน (Dark Fiber ก่อน Bandwidth) และตัดเลขท้ายศูนย์", () => {
    const d = buildConnectionDoc(sample);
    expect(d.tables.map((t) => t.serviceType)).toEqual(["DARK_FIBER", "BANDWIDTH"]);
    expect(d.tables[0].title).toBe("4.1 Dark Fiber");
    expect(d.tables[0].rows[0]).toEqual(["1", "ADSS", "ก", "ข", "12.5", "2", "1-2", ""]);
    expect(d.tables[1].rows[0].slice(0, 3)).toEqual(["1", "A", "B"]);
  });

  it("ความกว้างคอลัมน์รวมเท่าตาราง และจำนวนเซลล์ตรงกับหัวตาราง", () => {
    for (const t of buildConnectionDoc(null).tables) {
      expect(t.widths.reduce((a, b) => a + b, 0)).toBe(TABLE_WIDTH);
      expect(t.widths).toHaveLength(t.headers.length);
      expect(t.aligns).toHaveLength(t.headers.length);
    }
  });

  it("วันที่จัดทำเสมอ วันที่ส่งเมื่อส่งแล้ว; ผู้เซ็นที่ยังไม่กรอกเป็นเส้นปะ", () => {
    expect(buildConnectionDoc(sample).dates).toEqual(["วันที่จัดทำ 15 ธันวาคม 2569"]);
    expect(buildConnectionDoc({ ...sample, sentAt: "2026-12-16T03:00:00Z" }).dates[1]).toBe("ส่งให้ กบท. เมื่อ 16 ธันวาคม 2569");
    const d = buildConnectionDoc(sample);
    expect(d.signers[0].name).toBe("(นาย ก)");
    expect(d.signers[1].name).toContain("…");
    expect(longDateTh(null)).toBe("");
  });
});
