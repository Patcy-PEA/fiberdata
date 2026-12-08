import { describe, expect, it } from "vitest";
import { countCores, filterSegments, formatKm, isClaimableCore, planLineCores, planResize, resolveRegionId, totalsOf, type CoreRow, type SegmentListItem } from "./compute";

const free = (n: number): CoreRow => ({ id: `c${n}`, coreNumber: n, status: "FREE", serviceLineItemId: null, reservationId: null });
const used = (n: number, line: string): CoreRow => ({ id: `c${n}`, coreNumber: n, status: "IN_USE", serviceLineItemId: line, reservationId: null });
const pending = (id: string, line: string): CoreRow => ({ id, coreNumber: null, status: "PENDING", serviceLineItemId: line, reservationId: null });
const allFree = (total: number) => Array.from({ length: total }, (_, i) => free(i + 1));

describe("countCores", () => {
  it("รอระบุ (แถวไม่มีเลข) ไม่นับรวมกับว่าง และไม่ลดจำนวนว่าง", () => {
    const c = countCores(24, [...allFree(24), pending("p1", "L"), pending("p2", "L")]);
    expect(c).toMatchObject({ total: 24, free: 24, pending: 2, inUse: 0 });
  });
  it("นับแยกทุกสถานะ — ว่าง = ทั้งเส้น − สถานะอื่น", () => {
    const rows: CoreRow[] = [...allFree(24)];
    rows[0] = used(1, "L");
    rows[1] = used(2, "L");
    rows[2] = { ...free(3), status: "RESERVED" };
    rows[3] = { ...free(4), status: "PEA_INTERNAL" };
    rows[4] = { ...free(5), status: "FAULTY" };
    expect(countCores(24, rows)).toEqual({ total: 24, inUse: 2, reserved: 1, internal: 1, faulty: 1, free: 19, pending: 0 });
  });
  it("แถว core ไม่ครบตามจำนวนทั้งเส้น → ส่วนที่ไม่มีแถวถือว่าว่าง", () => {
    expect(countCores(24, [used(1, "L")]).free).toBe(23);
  });
});

const seg = (o: Partial<SegmentListItem>): SegmentListItem => ({
  id: "s",
  nodeA: "สฟฟ.ตัวอย่าง 1",
  nodeB: "สฟฟ.ตัวอย่าง 2",
  cableType: null,
  fiberStandard: null,
  distanceKm: "10.347",
  region: { code: "กฟฉ.3", office: "นครราชสีมา", index: 6 },
  province: "บุรีรัมย์",
  district: null,
  cores: countCores(24, allFree(24)),
  contractNos: [],
  companies: [],
  ...o,
});

describe("filterSegments", () => {
  const items = [
    seg({ id: "a", contractNos: ["บ.2/2569"], companies: ["บริษัท ตัวอย่าง เอ จำกัด"], cores: countCores(24, [...allFree(24), pending("p", "L")]) }),
    seg({ id: "b", nodeA: "ศรีราชา", nodeB: "เกาะสีชัง", cableType: "SUBMARINE", province: "ชลบุรี", region: { code: "กฟก.2", office: "ชลบุรี", index: 2 } }),
    seg({ id: "c", nodeA: "จุด ค", nodeB: "จุด ง", cableType: "ADSS", cores: countCores(24, [used(1, "L"), ...allFree(24).slice(1)]) }),
  ];
  const ids = (q: Parameters<typeof filterSegments>[1]) => filterSegments(items, q).map((s) => s.id);

  it("ค้นจากจุดต้นทาง/ปลายทาง จังหวัด เลขที่สัญญา ชื่อบริษัท (ไม่สนช่องว่าง)", () => {
    expect(ids({ q: "เกาะสี ชัง" })).toEqual(["b"]);
    expect(ids({ q: "ชลบุรี" })).toEqual(["b"]);
    expect(ids({ q: "บ.2/2569" })).toEqual(["a"]);
    expect(ids({ q: "ตัวอย่างเอ" })).toEqual(["a"]);
    expect(ids({ q: "ไม่มี" })).toEqual([]);
  });
  it("กรองเขต ชนิดสาย (รวมไม่ระบุชนิดสาย)", () => {
    expect(ids({ region: "กฟก.2" })).toEqual(["b"]);
    expect(ids({ cable: "SUBMARINE" })).toEqual(["b"]);
    expect(ids({ cable: "NONE" })).toEqual(["a"]);
  });
  it("กรองการใช้งาน: มีรอระบุ / มีใช้งาน / ยังไม่มีการใช้งาน", () => {
    expect(ids({ usage: "PENDING" })).toEqual(["a"]);
    expect(ids({ usage: "IN_USE" })).toEqual(["c"]);
    expect(ids({ usage: "IDLE" })).toEqual(["b"]);
  });
  it("totalsOf รวมระยะทางและ core ของรายการที่แสดง", () => {
    const t = totalsOf(items);
    expect(t).toMatchObject({ segments: 3, distanceKm: 31.041 });
    expect(t.cores).toMatchObject({ total: 72, inUse: 1, pending: 1, free: 71 });
    expect(t.topRegion?.count).toBeGreaterThan(0);
  });
  it("totalsOf หาเขตที่เส้นทางเยอะสุด (เสมอ → เลขน้อย) และ null เมื่อไม่มีเขต", () => {
    const rg = (code: string, index: number) => ({ code, office: "x", index });
    const mk = (region: ReturnType<typeof rg> | null) => ({ ...items[0], region });
    expect(totalsOf([mk(rg("กฟฉ.3", 6)), mk(rg("กฟก.1", 1)), mk(rg("กฟฉ.3", 6))]).topRegion).toMatchObject({ count: 2, region: { code: "กฟฉ.3" } });
    expect(totalsOf([mk(rg("กฟฉ.3", 6)), mk(rg("กฟก.1", 1))]).topRegion?.region.code).toBe("กฟก.1");
    expect(totalsOf([mk(null)]).topRegion).toBeNull();
  });
  it("formatKm ตัดศูนย์ท้าย", () => {
    expect(formatKm("10.900")).toBe("10.9");
    expect(formatKm("1234.5")).toBe("1,234.5");
  });
});

describe("planLineCores", () => {
  // บ.23/2567 ระบุ Core Number "4, 11" — รายการขอ 2 core ยังรอระบุทั้งคู่
  const rows = [...allFree(24), pending("p1", "L"), pending("p2", "L")];

  it("ระบุเลขครบ → จอง core ว่าง และลบแถวรอระบุทั้งหมด", () => {
    expect(planLineCores(rows, "L", [4, 11], 24)).toEqual({ ok: true, plan: { claim: ["c4", "c11"], release: [], removePending: ["p1", "p2"], createPending: 0 } });
  });
  it("ระบุบางส่วน → ที่เหลือยังรอระบุ", () => {
    expect(planLineCores(rows, "L", [4], 24)).toEqual({ ok: true, plan: { claim: ["c4"], release: [], removePending: ["p1"], createPending: 0 } });
  });
  it("เปลี่ยนเลข → คืน core เดิมเป็นว่าง จองเลขใหม่ จำนวนคงเดิม", () => {
    const r = [...allFree(24)];
    r[3] = used(4, "L");
    r[10] = used(11, "L");
    expect(planLineCores(r, "L", [4, 12], 24)).toEqual({ ok: true, plan: { claim: ["c12"], release: ["c11"], removePending: [], createPending: 0 } });
  });
  it("เอาเลขออก → กลับเป็นรอระบุ", () => {
    const r = [...allFree(24)];
    r[3] = used(4, "L");
    r[10] = used(11, "L");
    expect(planLineCores(r, "L", [], 24)).toEqual({ ok: true, plan: { claim: [], release: ["c4", "c11"], removePending: [], createPending: 2 } });
  });
  it("core ที่จอง: รอ กบข. ยืนยันจองผูกไม่ได้; ยืนยันแล้ว (ใช้งานไม่มีสัญญา) และจองแบบเดิมผูกได้", () => {
    const r = [...rows];
    r[4] = { ...free(5), status: "RESERVED", reservationId: "r1" };
    r[5] = { ...free(6), status: "IN_USE", reservationId: "r1" };
    r[6] = { ...free(7), status: "RESERVED" };
    expect(planLineCores(r, "L", [5], 24)).toEqual({ ok: false, error: "core 5 ไม่ว่าง" });
    expect(planLineCores(r, "L", [6, 7], 24)).toMatchObject({ ok: true, plan: { claim: ["c6", "c7"] } });
  });
  it("ปฏิเสธ: เกินจำนวนที่สัญญาขอ / core ไม่ว่าง / นอกช่วง / ซ้ำ / รายการไม่มี core ในเส้นทางนี้", () => {
    const r = [...rows];
    r[4] = used(5, "อื่น");
    r[5] = { ...free(6), status: "FAULTY" };
    expect(planLineCores(r, "L", [1, 2, 3], 24)).toMatchObject({ ok: false, error: expect.stringContaining("ไม่เกิน 2") });
    expect(planLineCores(r, "L", [5], 24)).toEqual({ ok: false, error: "core 5 ไม่ว่าง" });
    expect(planLineCores(r, "L", [6], 24)).toEqual({ ok: false, error: "core 6 ไม่ว่าง" });
    expect(planLineCores(r, "L", [25], 24).ok).toBe(false);
    expect(planLineCores(r, "L", [4, 4], 24).ok).toBe(false);
    expect(planLineCores(r, "ไม่มี", [4], 24).ok).toBe(false);
  });
  it("core ที่จองไว้ (RESERVED ไม่ผูกสัญญา) ผูกได้เหมือนว่าง; กฟภ.ใช้เอง/ชำรุด/ผูกรายการอื่น ยังไม่ว่าง", () => {
    const r = [...rows];
    r[2] = { ...free(3), status: "RESERVED" };
    r[3] = { ...free(4), status: "PEA_INTERNAL" };
    r[4] = { ...free(5), status: "FAULTY" };
    r[5] = { ...free(6), status: "RESERVED", serviceLineItemId: "อื่น" };
    expect(planLineCores(r, "L", [3], 24)).toEqual({ ok: true, plan: { claim: ["c3"], release: [], removePending: ["p1"], createPending: 0 } });
    expect(planLineCores(r, "L", [4], 24)).toEqual({ ok: false, error: "core 4 ไม่ว่าง" });
    expect(planLineCores(r, "L", [5], 24)).toEqual({ ok: false, error: "core 5 ไม่ว่าง" });
    expect(planLineCores(r, "L", [6], 24)).toEqual({ ok: false, error: "core 6 ไม่ว่าง" });
  });
});

describe("planResize", () => {
  it("เพิ่มจำนวน core → สร้าง core ว่างเลขที่ยังไม่มี", () => {
    expect(planResize(allFree(24), 26)).toEqual({ ok: true, plan: { create: [25, 26], remove: [] } });
  });
  it("ลดจำนวน → ลบ core ว่างท้ายเส้น", () => {
    expect(planResize(allFree(24), 22)).toEqual({ ok: true, plan: { create: [], remove: ["c23", "c24"] } });
  });
  it("ลดไม่ได้ถ้า core ที่จะหายยังไม่ว่าง", () => {
    const r = allFree(24);
    r[23] = used(24, "L");
    expect(planResize(r, 12)).toEqual({ ok: false, error: "ลดเหลือ 12 core ไม่ได้ — core 24 ยังไม่ว่าง" });
  });
  it("แถวรอระบุ (ไม่มีเลข) ไม่กระทบ", () => {
    expect(planResize([...allFree(24), pending("p", "L")], 24)).toEqual({ ok: true, plan: { create: [], remove: [] } });
  });
});

describe("resolveRegionId", () => {
  const rules = [
    { name: "ตัวอย่างบุรี", defaultRegionId: "กฟต.1", overrides: [{ district: "ทดสอบ", regionId: "กฟก.3" }] },
    { name: "บุรีรัมย์", defaultRegionId: "กฟฉ.3", overrides: [] },
  ];
  it("จังหวัดที่แยกเขตตามอำเภอ: อำเภอที่ override → เขตของอำเภอ, อำเภออื่น → เขตปริยาย", () => {
    expect(resolveRegionId("ตัวอย่างบุรี", "ทดสอบ", rules)).toBe("กฟก.3");
    expect(resolveRegionId("จังหวัดตัวอย่างบุรี", "อ.ทดสอบ", rules)).toBe("กฟก.3");
    expect(resolveRegionId("ตัวอย่างบุรี", "อำเภออื่น", rules)).toBe("กฟต.1");
    expect(resolveRegionId("ตัวอย่างบุรี", null, rules)).toBe("กฟต.1");
  });
  it("จังหวัดทั่วไป → เขตปริยาย; ไม่รู้จัก/ไม่ระบุ → null", () => {
    expect(resolveRegionId("บุรีรัมย์", "เมือง", rules)).toBe("กฟฉ.3");
    expect(resolveRegionId("ไม่มีจังหวัดนี้", null, rules)).toBeNull();
    expect(resolveRegionId(null, "ทดสอบ", rules)).toBeNull();
  });
});

describe("isClaimableCore", () => {
  it("ว่าง / จองแบบเดิม / ใบภายนอกที่ยืนยันแล้ว = ผูกได้", () => {
    expect(isClaimableCore(free(1))).toBe(true);
    expect(isClaimableCore({ ...free(1), status: "RESERVED" })).toBe(true);
    expect(isClaimableCore({ ...free(1), status: "IN_USE", reservationId: "r1" })).toBe(true);
  });
  it("รอยืนยัน / ผูกสัญญาแล้ว / ใช้งานไม่มีการจอง / กฟภ.ใช้เอง / ชำรุด = ผูกไม่ได้", () => {
    expect(isClaimableCore({ ...free(1), status: "RESERVED", reservationId: "r1" })).toBe(false);
    expect(isClaimableCore(used(1, "L"))).toBe(false);
    expect(isClaimableCore({ ...used(1, "L"), reservationId: "r1" })).toBe(false);
    expect(isClaimableCore({ ...free(1), status: "IN_USE" })).toBe(false);
    expect(isClaimableCore({ ...free(1), status: "PEA_INTERNAL" })).toBe(false);
    expect(isClaimableCore({ ...free(1), status: "FAULTY" })).toBe(false);
  });
});
