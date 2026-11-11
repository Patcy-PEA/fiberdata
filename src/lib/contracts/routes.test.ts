import { describe, expect, it } from "vitest";
import { cableAccepts, findSegment, newSegmentCable, normNode, routeKey, similarCompanyName, type SegmentLite } from "./routes";

const seg = (o: Partial<SegmentLite> = {}): SegmentLite => ({ id: "s1", nodeA: "สถานีไฟฟ้าจุน", nodeB: "ODF Outdoor", cableType: "ADSS", distanceKm: "13.717", ...o });

describe("normNode / routeKey", () => {
  it("ตัดช่องว่าง ยุบช่องว่างซ้อน ตัวพิมพ์เล็ก", () => {
    expect(normNode("  ODF  Outdoor ")).toBe("odf outdoor");
  });
  it("ไม่สนทิศทาง", () => {
    expect(routeKey("ก", "ข")).toBe(routeKey("ข", "ก"));
  });
  it("ช่องว่างกลางคำภาษาไทยไม่ใช่ชื่อเดียวกัน", () => {
    expect(normNode("สถานีไฟฟ้า  จุน ")).not.toBe(normNode("สถานีไฟฟ้าจุน"));
  });
});

describe("findSegment", () => {
  it("จับคู่ทั้งสองทิศ ไม่สนช่องว่าง/ตัวพิมพ์ และตรวจชนิดสาย", () => {
    const segs = [seg()];
    expect(findSegment(segs, "DARK_FIBER", "ADSS", "odf  outdoor", "สถานีไฟฟ้าจุน")?.id).toBe("s1");
    expect(findSegment(segs, "DARK_FIBER", null, "สถานีไฟฟ้าจุน", "ODF Outdoor")?.id).toBe("s1");
    expect(findSegment(segs, "DARK_FIBER", "FIG8", "odf outdoor", "สถานีไฟฟ้าจุน")).toBeNull();
    expect(findSegment(segs, "OPGW", null, "odf outdoor", "สถานีไฟฟ้าจุน")).toBeNull();
    expect(findSegment(segs, "WAVELENGTH", null, "odf outdoor", "สถานีไฟฟ้าจุน")?.id).toBe("s1");
  });
  it("เส้นทางที่ไม่ระบุชนิดสายรับ OPGW ได้", () => {
    expect(findSegment([seg({ cableType: null })], "OPGW", null, "ODF Outdoor", "สถานีไฟฟ้าจุน")?.id).toBe("s1");
  });
  it("คนละคู่จุด → null", () => {
    expect(findSegment([seg()], "DARK_FIBER", "ADSS", "ODF Outdoor", "ที่อื่น")).toBeNull();
  });
});

describe("cableAccepts / newSegmentCable", () => {
  it("บริการอื่นไม่ใช้เส้นทางสาย", () => {
    expect(cableAccepts("BANDWIDTH", null, null)).toBe(false);
    expect(cableAccepts("SITE", null, null)).toBe(false);
    expect(cableAccepts("CONDUIT", null, null)).toBe(false);
    expect(cableAccepts("SUBMARINE", null, "SUBMARINE")).toBe(true);
  });
  it("ชนิดสายของเส้นทางใหม่", () => {
    expect(newSegmentCable("DARK_FIBER", null)).toBe("ADSS");
    expect(newSegmentCable("DARK_FIBER", "FIG8")).toBe("FIG8");
    expect(newSegmentCable("OPGW", null)).toBe("OPGW");
    expect(newSegmentCable("SUBMARINE", null)).toBe("SUBMARINE");
    expect(newSegmentCable("WAVELENGTH", null)).toBeNull();
  });
});

describe("similarCompanyName", () => {
  it("ตัดคำนำหน้า/ท้ายชื่อแล้วเทียบ", () => {
    expect(similarCompanyName("บริษัท สุริยาพัฒน์ จำกัด", "สุริยาพัฒน์")).toBe(true);
    expect(similarCompanyName("บริษัท ก จำกัด (มหาชน)", "บริษัท ข จำกัด")).toBe(false);
  });
});
