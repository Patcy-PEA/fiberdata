import { describe, expect, it } from "vitest";
import { portHint } from "./standard";
import { parseDevice, parsePort, parseRoute } from "./validate";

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
  it("คู่สัญญา + สัญญา + เส้นทาง (ไม่เขียนคอลัมน์วงจรแบบเดิม แม้ฟอร์มเก่าส่ง circuit มา)", () => {
    const r = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", routeId: "r1", circuit: "[\"A\",null]", serviceType: "L2VPN_P2P" }));
    expect(r).toEqual({
      ok: true,
      data: { status: "IN_USE", ownerType: "CUSTOMER", ownerCustomerId: "c1", ownerName: null, ownerUnit: null, contractId: "k1", routeId: "r1", serviceType: "L2VPN_P2P", serviceTypeOther: null, note: null },
    });
  });
  it("ชำรุด/จอง: ไม่มีผู้ใช้/สัญญา/service type, ต้องมีเหตุผล; ผูกเส้นทางได้เฉพาะ จอง", () => {
    const f = parsePort(src({ status: "FAULTY", note: "port ไหม้", ownerType: "PEA", ownerName: "x", contractId: "k1", routeId: "r1", serviceType: "L3VPN" }));
    expect(f).toEqual({ ok: true, data: { status: "FAULTY", ownerType: null, ownerCustomerId: null, ownerName: null, ownerUnit: null, contractId: null, routeId: null, serviceType: null, serviceTypeOther: null, note: "port ไหม้" } });
    const r = parsePort(src({ status: "RESERVED", note: "จองให้ บ.ตัวอย่าง", routeId: "r1" }));
    expect(r.ok && r.data).toMatchObject({ status: "RESERVED", ownerType: null, routeId: "r1", note: "จองให้ บ.ตัวอย่าง" });
    const noReason = parsePort(src({ status: "FAULTY" }));
    expect(!noReason.ok && Object.keys(noReason.errors)).toEqual(["note"]);
    const bad = parsePort(src({ status: "FREE" }));
    expect(!bad.ok && Object.keys(bad.errors)).toEqual(["status"]);
  });
  it("routeId: ผูกเส้นทางได้ทั้ง port กฟภ. และคู่สัญญา (ไม่ต้องมีสัญญา)", () => {
    const a = parsePort(src({ ownerType: "PEA", ownerName: "INMS", routeId: " r1 " }));
    expect(a.ok && a.data).toMatchObject({ routeId: "r1", contractId: null });
    const b = parsePort(src({ ownerType: "CUSTOMER", ownerCustomerId: "c1", contractId: "k1", routeId: "r1" }));
    expect(b.ok && b.data).toMatchObject({ routeId: "r1", contractId: "k1" });
  });
  it("ผู้ใช้งาน (ownerUnit) ของ port กฟภ.: บังคับเมื่อฟอร์มส่งช่องนี้มา (แผงหน้าเส้นทาง), ฟอร์มเดิมที่ไม่ส่งช่องนี้ไม่บังคับ, ชนิดอื่นไม่เก็บ", () => {
    const ok = parsePort(src({ ownerType: "PEA", ownerName: "CSCS/SCPS", ownerUnit: "  กฟจ.ตัวอย่าง   แผนกสื่อสาร " }));
    expect(ok.ok && ok.data).toMatchObject({ ownerName: "CSCS/SCPS", ownerUnit: "กฟจ.ตัวอย่าง แผนกสื่อสาร" });
    const missing = parsePort(src({ ownerType: "PEA", ownerName: "CSCS/SCPS", ownerUnit: "" }));
    expect(!missing.ok && Object.keys(missing.errors)).toEqual(["ownerUnit"]);
    const legacyForm = parsePort(src({ ownerType: "PEA", ownerName: "CSCS/SCPS" }));
    expect(legacyForm.ok && legacyForm.data.ownerUnit).toBeNull();
    const tooLong = parsePort(src({ ownerType: "PEA", ownerName: "x", ownerUnit: "ก".repeat(201) }));
    expect(!tooLong.ok && tooLong.errors.ownerUnit).toBe("ยาวเกิน 200 ตัวอักษร");
    const other = parsePort(src({ ownerType: "OTHER", ownerName: "บริษัทอื่น", ownerUnit: "ไม่ควรเก็บ" }));
    expect(other.ok && other.data.ownerUnit).toBeNull();
  });
  it("ระบบงาน กฟภ. ต้องมีชื่อ; Other ต้องระบุ", () => {
    const b = parsePort(src({ ownerType: "PEA", serviceType: "OTHER" }));
    expect(!b.ok && Object.keys(b.errors).sort()).toEqual(["ownerName", "serviceTypeOther"]);
    const c = parsePort(src({ ownerType: "PEA", ownerName: "INMS", serviceType: "OTHER", serviceTypeOther: "MPLS-TP" }));
    expect(c.ok && c.data).toMatchObject({ ownerName: "INMS", serviceType: "OTHER", serviceTypeOther: "MPLS-TP", ownerCustomerId: null, contractId: null });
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
