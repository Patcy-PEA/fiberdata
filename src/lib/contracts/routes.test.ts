import { describe, expect, it } from "vitest";
import { cableAccepts, findSegment, newRoutesOf, newSegmentCable, normNode, pairedEnds, pairedRoutes, routeCoreOverflow, routeKey, similarCompanyName, type SegmentLite } from "./routes";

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

describe("routeCoreOverflow", () => {
  const row = (origin: string, destination: string, quantity: string, o: Record<string, unknown> = {}) => ({
    serviceType: "DARK_FIBER" as const,
    cableType: "ADSS" as const,
    origin,
    destination,
    quantity,
    fiberSegmentId: null as string | null,
    ...o,
  });
  const big = { ...seg({ id: "big" }), totalCores: 48 };

  it("เส้นทางใหม่ A→B 12 + B→A 12 = 24 → ไม่มี error", () => {
    expect(routeCoreOverflow([row("ก", "ข", "12"), row("ข", "ก", "12")], []).size).toBe(0);
  });
  it("เส้นทางใหม่ 20 + 10 → ทั้งสองแถวได้ข้อความ", () => {
    const m = routeCoreOverflow([row(" ก ", "ข", "20"), row("ข", "ก", "10")], []);
    const msg = "เส้นทาง ก – ข ใช้รวม 30 core เกินจำนวน core ของเส้นทาง (24 core) อยู่ 6 core";
    expect([...m.entries()]).toEqual([
      [0, msg],
      [1, msg],
    ]);
  });
  it("ช่วงสายเดิม 48 core: 30 + 10 → ok; 30 + 20 → เกิน 2", () => {
    const a = [row("สถานีไฟฟ้าจุน", "ODF Outdoor", "30"), row("odf outdoor", "สถานีไฟฟ้าจุน", "10")];
    expect(routeCoreOverflow(a, [big]).size).toBe(0);
    const m = routeCoreOverflow([a[0], row("odf outdoor", "สถานีไฟฟ้าจุน", "20")], [big]);
    expect(m.get(1)).toContain("อยู่ 2 core");
  });
  it("fiberSegmentId ชนะการจับคู่ชื่อ และแถวที่ไม่ใช่เส้นทาง/ไม่มีปลายทางถูกข้าม", () => {
    const small = { ...seg({ id: "small", nodeA: "x", nodeB: "y" }), totalCores: 10 };
    const m = routeCoreOverflow([row("ก", "ข", "8", { fiberSegmentId: "small" }), row("x", "y", "8"), row("ก", "", "99"), row("ก", "ข", "99", { serviceType: "BANDWIDTH" })], [small]);
    expect([...m.keys()]).toEqual([0, 1]);
  });
  it("ระยะ (phase) ต่างกันไม่รวมกัน — เรียกแยกต่อ phase", () => {
    expect(routeCoreOverflow([row("ก", "ข", "20")], []).size).toBe(0);
    expect(routeCoreOverflow([row("ก", "ข", "10")], []).size).toBe(0);
  });
});

describe("pairedEnds", () => {
  const segs: SegmentLite[] = [
    { id: "1", nodeA: "สถานี ก", nodeB: "สถานี ข", cableType: "ADSS", distanceKm: "10.5" },
    { id: "2", nodeA: "สถานี ค", nodeB: "สถานี  ก ", cableType: null, distanceKm: "3" },
    { id: "3", nodeA: "สถานี ก", nodeB: "สถานี ง", cableType: "OPGW", distanceKm: "7" },
    { id: "4", nodeA: "สถานี ข", nodeB: "สถานี ก", cableType: "ADSS", distanceKm: "99" },
  ];
  it("คืนปลายอีกด้านของเส้นทางที่ต่อกับต้นทาง ไม่สนทิศทาง/ช่องว่าง ไม่ซ้ำ เรียงตามชื่อ เฉพาะชนิดสายที่รองรับ", () => {
    expect(pairedEnds(segs, "DARK_FIBER", "ADSS", " สถานี  ก")).toEqual([
      { name: "สถานี ข", distanceKm: "10.5" },
      { name: "สถานี ค", distanceKm: "3" },
    ]);
    expect(pairedEnds(segs, "OPGW", null, "สถานี ก").map((x) => x.name)).toEqual(["สถานี ค", "สถานี ง"]);
  });
  it("ต้นทางว่างหรือไม่มีในระบบ → ไม่มีคำแนะนำ", () => {
    expect(pairedEnds(segs, "DARK_FIBER", "ADSS", "  ")).toEqual([]);
    expect(pairedEnds(segs, "DARK_FIBER", "ADSS", "จุดใหม่")).toEqual([]);
  });
});

describe("pairedRoutes — คู่เส้นทางในทะเบียน Bandwidth / ท่อ", () => {
  const routes = [
    { origin: "สถานี ก", destination: "สถานี ข", distanceKm: "5" },
    { origin: "สถานี ค", destination: " สถานี  ก", distanceKm: "8" },
    { origin: "สถานี ก", destination: null },
    { origin: "สถานี ข", destination: "สถานี ก", distanceKm: "9" },
  ];
  it("คืนปลายอีกด้านไม่ซ้ำ ไม่สนทิศทาง/ช่องว่าง เรียงตามชื่อ และข้ามเส้นทางจุดเดียว", () => {
    expect(pairedRoutes(routes, "สถานี ก")).toEqual([
      { name: "สถานี ข", distanceKm: "5" },
      { name: "สถานี ค", distanceKm: "8" },
    ]);
  });
  it("ต้นทางว่างหรือไม่มีในทะเบียน → ไม่มีคำแนะนำ", () => {
    expect(pairedRoutes(routes, " ")).toEqual([]);
    expect(pairedRoutes(routes, "จุดใหม่")).toEqual([]);
  });
});

describe("newRoutesOf — เส้นทางใหม่ที่จะสร้างใน Fiber optic", () => {
  const line = (origin: string, destination: string, o: object = {}) => ({ serviceType: "DARK_FIBER" as const, cableType: "ADSS" as const, origin, destination, ...o });
  it("ข้ามเส้นทางที่มีในระบบ (ทั้งสองทิศ) และแถวที่ปลายทางยังว่าง", () => {
    expect(newRoutesOf([line("odf outdoor", "สถานีไฟฟ้าจุน"), line("ก", "")], [seg()])).toEqual([]);
  });
  it("ต้น→ปลาย กับ ปลาย→ต้น = เส้นเดียว; ชนิดสายต่างกัน = คนละเส้น", () => {
    const r = newRoutesOf([line("ก", "ข"), line("ข", "ก"), line("ก", "ข", { cableType: "FIG8" })], []);
    expect(r).toEqual([
      { origin: "ก", destination: "ข", cableType: "ADSS" },
      { origin: "ก", destination: "ข", cableType: "FIG8" },
    ]);
  });
  it("ไม่นับหมวดที่ไม่ใช่ช่วงสาย", () => {
    expect(newRoutesOf([{ serviceType: "CONDUIT", cableType: null, origin: "ก", destination: "ข" }], [])).toEqual([]);
  });
});
