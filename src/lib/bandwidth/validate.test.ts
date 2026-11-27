import { describe, expect, it } from "vitest";
import { portHint } from "./standard";
import { circuitKey, circuitValue, parseDevice, parsePort, parseRoute } from "./validate";

const src = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

describe("portHint (ชื่อแนะนำตามมาตรฐาน กฟภ.)", () => {
  const router = { kind: "ROUTER" as const, standard: true, atOffice: false };
  it("Router: สถานีไฟฟ้า/สำนักงานใช้คอลัมน์ต่างกัน, port 9–16 มีเลขชุดที่สอง", () => {
    expect(portHint(router, 1)).toEqual({ label: "CSCS/SCPS (Redundant)", alt: null, surge: false });
    expect(portHint({ ...router, atOffice: true }, 1)?.label).toBe("ระบบงานในอนาคต");
    expect(portHint({ ...router, atOffice: true }, 14)?.label).toBe("CCTV for กฟฟ.จุดรวมงาน");
    expect(portHint(router, 9)).toMatchObject({ label: "CSCS/SCPS (Main)", alt: 1 });
    expect(portHint(router, 17)).toBeNull();
  });
  it("Access Switch: ช่วง port + Surge Protection, port 33–48 มีเลขชุดที่สอง", () => {
    const sw = { kind: "ACCESS_SWITCH" as const, standard: true, atOffice: false };
    expect(portHint(sw, 12)).toEqual({ label: "Digital Power Meter (DPM)", alt: null, surge: true });
    expect(portHint(sw, 26)?.surge).toBe(true);
    expect(portHint(sw, 27)?.surge).toBe(false);
    expect(portHint(sw, 40)).toMatchObject({ label: "CSCS/SCPS for Non-PEA (SPP & VSPP)", alt: 8 });
    expect(portHint(sw, 48)).toMatchObject({ label: "Up Link to IP Access Router", alt: 16 });
    expect(portHint(sw, 49)).toBeNull();
  });
  it("ไม่ใช้มาตรฐาน → ไม่มีชื่อแนะนำ", () => {
    expect(portHint({ ...router, standard: false }, 1)).toBeNull();
  });
});

describe("parseDevice", () => {
  const ok = { siteId: "s1", kind: "ROUTER", name: " Router  ชั้น 2 ", portCount: "16", standard: "1", atOffice: "1" };
  it("แปลงค่า + ตัดช่องว่าง", () => {
    expect(parseDevice(src(ok))).toEqual({ ok: true, data: { siteId: "s1", kind: "ROUTER", name: "Router ชั้น 2", standard: true, atOffice: true, portCount: 16, note: null } });
  });
  it("atOffice ใช้กับ Router มาตรฐานเท่านั้น", () => {
    const r = parseDevice(src({ ...ok, kind: "ACCESS_SWITCH" }));
    expect(r.ok && r.data.atOffice).toBe(false);
    const r2 = parseDevice(src({ ...ok, standard: "" }));
    expect(r2.ok && r2.data).toMatchObject({ standard: false, atOffice: false });
  });
  it("ตรวจช่องบังคับและจำนวน port", () => {
    const r = parseDevice(src({ kind: "X", portCount: "1.5" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["kind", "name", "portCount", "siteId"]);
    const big = parseDevice(src({ ...ok, portCount: "257" }));
    expect(!big.ok && big.errors.portCount).toBeTruthy();
  });
});

describe("parsePort", () => {
  it("คู่สัญญา + สัญญา + วงจร (ต้นทาง–ปลายทาง)", () => {
    const r = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", circuit: circuitValue("บุรีรัมย์ 1", "บุรีรัมย์ 2"), serviceType: "L2VPN_P2P" }));
    expect(r).toEqual({
      ok: true,
      data: { ownerType: "CUSTOMER", ownerCustomerId: "c1", ownerName: null, contractId: "k1", routeId: null, lineOrigin: "บุรีรัมย์ 1", lineDestination: "บุรีรัมย์ 2", serviceType: "L2VPN_P2P", serviceTypeOther: null, note: null },
    });
  });
  it("routeId: ผูกเส้นทางได้ทั้ง port กฟภ. และคู่สัญญา (ไม่ต้องมีสัญญา)", () => {
    const a = parsePort(src({ ownerType: "PEA", ownerName: "INMS", routeId: " r1 " }));
    expect(a.ok && a.data).toMatchObject({ routeId: "r1", contractId: null, lineOrigin: null, lineDestination: null });
    const b = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", routeId: "r1" }));
    expect(b.ok && b.data).toMatchObject({ routeId: "r1", contractId: "k1" });
  });
  it("วงจรจุดเดียว (ไม่มีปลายทาง)", () => {
    const r = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", circuit: circuitValue("สนญ.", null) }));
    expect(r.ok && [r.data.lineOrigin, r.data.lineDestination]).toEqual(["สนญ.", null]);
  });
  it("วงจรต้องมีสัญญา; ระบบงาน กฟภ. ต้องมีชื่อ; Other ต้องระบุ", () => {
    const a = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", circuit: circuitValue("A", null) }));
    expect(!a.ok && a.errors.circuit).toBeTruthy();
    const b = parsePort(src({ ownerType: "PEA", serviceType: "OTHER" }));
    expect(!b.ok && Object.keys(b.errors).sort()).toEqual(["ownerName", "serviceTypeOther"]);
    const c = parsePort(src({ ownerType: "PEA", ownerName: "INMS", serviceType: "OTHER", serviceTypeOther: "MPLS-TP" }));
    expect(c.ok && c.data).toMatchObject({ ownerName: "INMS", serviceType: "OTHER", serviceTypeOther: "MPLS-TP", ownerCustomerId: null, contractId: null });
    expect(parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", circuit: "{bad" })).ok).toBe(false);
  });
  it("circuitKey ไม่สนเว้นวรรค/ตัวพิมพ์", () => {
    expect(circuitKey(" บุรีรัมย์  1", "DC")).toBe(circuitKey("บุรีรัมย์ 1", "dc"));
    expect(circuitKey("A", null)).toBe(circuitKey("a", ""));
  });
});

describe("parseRoute", () => {
  const route = (o: Record<string, string> = {}) => parseRoute(src({ origin: "บุรีรัมย์ 1", ...o }));
  it("ต้นทางบังคับ; ปลายทางว่าง = จุดเดียว (null)", () => {
    const a = parseRoute(src({ origin: "  " }));
    expect(!a.ok && a.errors.origin).toBeTruthy();
    const b = route({ destination: " " });
    expect(b.ok && b.data).toMatchObject({ origin: "บุรีรัมย์ 1", destination: null, originSiteId: null, regionId: null, note: null });
  });
  it("ปลายทางเท่าต้นทาง (ไม่สนช่องว่าง/ตัวพิมพ์) = error", () => {
    const r = parseRoute(src({ origin: "DC  Main", destination: " dc main" }));
    expect(!r.ok && Object.keys(r.errors)).toEqual(["destination"]);
    expect(route({ destination: "บุรีรัมย์ 2" }).ok).toBe(true);
  });
  it("โหมดสองจุด (mode=pair) ต้องระบุปลายทาง; โหมดจุดเดียว/ไม่ส่ง mode เหมือนเดิม", () => {
    const r = route({ mode: "pair", destination: " " });
    expect(!r.ok && r.errors.destination).toBe("ระบุปลายทาง หรือเลือกจุดเดียว");
    expect(route({ mode: "pair", destination: "บุรีรัมย์ 2" }).ok).toBe(true);
    expect(route({ mode: "single" }).ok).toBe(true);
    expect(route({}).ok).toBe(true);
  });
  it("จำกัดความยาว: ต้นทาง/ปลายทาง 200, หมายเหตุ 500, จังหวัด/อำเภอ 100", () => {
    const r = route({ origin: "ก".repeat(201), destination: "ข".repeat(201), note: "ค".repeat(501), province: "ง".repeat(101), district: "จ".repeat(101) });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["destination", "district", "note", "origin", "province"]);
  });
  it("รับสถานที่/เขต/จังหวัด/อำเภอ/หมายเหตุ", () => {
    const r = route({ destination: "บุรีรัมย์ 2", originSiteId: "s1", destinationSiteId: "s2", regionId: "r1", province: "บุรีรัมย์", district: "เมือง", note: "ทดสอบ" });
    expect(r.ok && r.data).toEqual({ origin: "บุรีรัมย์ 1", destination: "บุรีรัมย์ 2", originSiteId: "s1", destinationSiteId: "s2", regionId: "r1", province: "บุรีรัมย์", district: "เมือง", note: "ทดสอบ" });
  });
});
