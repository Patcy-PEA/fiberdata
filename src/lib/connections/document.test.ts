import { describe, expect, it } from "vitest";
import { buildConnectionDoc, introParts, TABLE_WIDTH, longDateTh, type ConnectionForDoc } from "./document";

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
  pea: { name: "นาย ก", position: "วิศวกร", division: "", date: "2026-12-15", signature: null },
  company: { name: "", position: "", division: "", date: null, signature: null },
};

describe("buildConnectionDoc", () => {
  it("ฟอร์มเปล่า: 4 ตารางตามแบบ กฟภ. ประเภทละ 2 แถวว่าง และช่องกรอกเป็นเส้นปะ", () => {
    const d = buildConnectionDoc(null);
    expect(d.tables.map((t) => t.serviceType)).toEqual(["DARK_FIBER", "BANDWIDTH", "SITE", "CONDUIT"]);
    expect(d.tables.every((t) => t.rows.length === 2 && t.rows.every((r) => r.slice(1).every((x) => x === "")))).toBe(true);
    expect(d.intro.filter((p) => p.blank).length).toBeGreaterThanOrEqual(7);
    expect(d.tablesHeading).toBe("รายการใช้บริการ");
    expect(d.certify.checked).toBe(false);
  });

  it("ใบจริง: มีเฉพาะบริการที่ใช้ เรียงมาตรฐาน (Dark Fiber ก่อน Bandwidth) และตัดเลขท้ายศูนย์", () => {
    const d = buildConnectionDoc(sample);
    expect(d.tables.map((t) => t.serviceType)).toEqual(["DARK_FIBER", "BANDWIDTH"]);
    expect(d.tables[0].title).toBe("1. เส้นใยแก้วนำแสง (ADSS)");
    expect(d.tables[0].headers).toEqual(["ลำดับ", "ต้นทาง", "ปลายทาง", "จำนวน (core)", "ระยะทาง (กม.)", "หมายเลข core"]);
    expect(d.tables[0].rows[0]).toEqual(["1", "ก", "ข", "2", "12.5", "1-2"]);
    expect(d.tables[1].rows[0].slice(0, 3)).toEqual(["1", "A", "B"]);
  });

  it("คอลัมน์หมายเหตุแสดงเมื่อมีแถวที่กรอกหมายเหตุเท่านั้น", () => {
    const withNote = { ...sample, lines: sample.lines.map((l) => (l.serviceType === "DARK_FIBER" ? { ...l, note: "ต่อสำรอง" } : l)) };
    expect(buildConnectionDoc(withNote).tables[0].headers.at(-1)).toBe("หมายเหตุ");
    expect(buildConnectionDoc(sample).tables[0].headers).not.toContain("หมายเหตุ");
  });

  it("ย่อหน้าเปิดตามแบบฟอร์ม: ค่าที่กรอกเป็น fill, วันที่แยกวัน/เดือน/พ.ศ.", () => {
    const text = introParts(sample).map((p) => p.text).join("");
    expect(text).toContain("การไฟฟ้าส่วนภูมิภาค เขต กฟฉ.3 จังหวัด นครราชสีมา สถานที่ สถานีไฟฟ้า ตัวอย่าง");
    expect(text).toContain("ตัวแทน บริษัท ตัวอย่าง จำกัด โดย คุณ ผู้แทน โทร 081");
    expect(text).toContain("วันที่ 20 เดือน ธันวาคม พ.ศ. 2569");
    expect(introParts(sample).filter((p) => p.fill).map((p) => p.text)).toContain("นครราชสีมา");
  });

  it("ย่อหน้าเปิด: ช่องที่ไม่ได้กรอกในใบที่กรอกแล้วถูกตัดออก (ไม่มีเส้นประ)", () => {
    const text = introParts({ ...sample, repPhone: "", provinceName: "" }).map((p) => p.text).join("");
    expect(text).not.toContain("โทร");
    expect(text).not.toContain("จังหวัด");
    expect(text).toContain("เขต กฟฉ.3");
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
    expect(d.signers[0].name).toBe("(โดย คุณ นาย ก)");
    expect(d.signers[1].name).toContain("…");
    expect(longDateTh(null)).toBe("");
  });
});
