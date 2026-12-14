import { describe, expect, it } from "vitest";
import type { ServiceType } from "@/generated/prisma/enums";
import type { LineItemRow, PhaseRow, RevisionRow } from "./load-detail";
import { changeSummary, currentMonthlyTotal, effectiveVersion, groupServices, lineKey, pickView, previousPhase, serviceHref } from "./view";

let seq = 0;
function ln(type: ServiceType, origin: string, dest: string | null, qty: number | null, km: number | null, rate: number | null, amount: string, extra: Partial<LineItemRow> = {}): LineItemRow {
  seq += 1;
  return {
    id: `l${seq}`,
    lineNo: seq,
    serviceType: type,
    cableType: null,
    origin,
    destination: dest,
    quantity: qty == null ? null : String(qty),
    quantityUnit: null,
    circuitCount: null,
    coreNumbers: [],
    distanceKm: km == null ? null : String(km),
    rate: rate == null ? null : String(rate),
    monthlyAmount: amount,
    shareRatio: null,
    sharedWith: [],
    fiberSegmentId: null,
    note: null,
    cores: { numbered: [], pending: 0 },
    ...extra,
  };
}
function phase(no: number, start: string | null, end: string | null, total: string, lines: LineItemRow[] = []): PhaseRow {
  return { id: `p${no}-${start}`, phaseNo: no, effectiveStart: start, effectiveEnd: end, monthlyTotal: total, lineItems: lines };
}
function rev(no: number, type: RevisionRow["revisionType"], phases: PhaseRow[]): RevisionRow {
  return { id: `r${no}`, revisionNo: no, revisionType: type, signedDate: null, documentRefs: [], totalContractValue: null, guaranteeAmount: null, guarantees: [], note: null, sharedWith: [], phases };
}

const TODAY = "2026-11-10";

describe("effectiveVersion", () => {
  it("rev 2 with phase covering today is EFFECTIVE", () => {
    const r = [
      rev(2, "AMENDMENT", [phase(1, "2025-02-19", "2026-09-30", "100.00"), phase(2, "2026-10-01", "2028-12-31", "200.00")]),
    ];
    expect(effectiveVersion(r, TODAY)).toMatchObject({ revisionNo: 2, state: "EFFECTIVE" });
  });
  it("NOT_STARTED with startsOn", () => {
    const r = [rev(0, "ORIGINAL", [phase(1, "2027-01-01", "2028-12-31", "1.00")])];
    expect(effectiveVersion(r, TODAY)).toEqual({ revisionNo: 0, state: "NOT_STARTED", startsOn: "2027-01-01" });
  });
  it("เลยวันสิ้นสุดแต่ไม่ได้ยกเลิก = ต่ออายุอัตโนมัติ → ฉบับสูงสุดยังมีผล", () => {
    const r = [rev(0, "ORIGINAL", [phase(1, "2024-01-01", "2025-12-31", "1.00")])];
    expect(effectiveVersion(r, TODAY)).toEqual({ revisionNo: 0, state: "EFFECTIVE", startsOn: null });
    expect(pickView(r, TODAY, {}).phase?.phaseNo).toBe(1);
  });
  it("null when no revisions", () => {
    expect(effectiveVersion([], TODAY)).toBeNull();
  });
  it("later revision not yet started leaves earlier one EFFECTIVE", () => {
    const r = [rev(1, "AMENDMENT", [phase(1, "2027-01-01", "2028-12-31", "2.00")]), rev(0, "ORIGINAL", [phase(1, "2025-10-01", "2028-12-31", "1.00")])];
    expect(effectiveVersion(r, TODAY)).toMatchObject({ revisionNo: 0, state: "EFFECTIVE" });
  });
  it("gap between phases with a later phase starting → NOT_STARTED with that date", () => {
    const r = [rev(0, "ORIGINAL", [phase(1, "2025-01-01", "2026-10-31", "1.00"), phase(2, "2027-02-01", "2028-12-31", "2.00")])];
    expect(effectiveVersion(r, TODAY)).toEqual({ revisionNo: 0, state: "NOT_STARTED", startsOn: "2027-02-01" });
  });
  it("cancelled contract is never EFFECTIVE", () => {
    const r = [rev(0, "ORIGINAL", [phase(1, "2025-01-01", "2028-12-31", "1.00")])];
    expect(effectiveVersion(r, TODAY, { cancelled: true })).toEqual({ revisionNo: 0, state: "ENDED", startsOn: null });
    expect(pickView(r, TODAY, {}, { cancelled: true }).isEffective).toBe(false);
  });
  it("falls back to highest revision (still in force) when timeline throws", () => {
    const r = [rev(1, "AMENDMENT", [phase(1, "2026-01-01", "2028-12-31", "2.00")]), rev(0, "ORIGINAL", [phase(1, "2025-01-01", "2025-06-30", "1.00"), phase(2, "2025-06-01", "2026-12-31", "1.00")])];
    expect(effectiveVersion(r, TODAY)).toEqual({ revisionNo: 1, state: "EFFECTIVE", startsOn: null });
  });
});

describe("currentMonthlyTotal", () => {
  it("uses the effective revision, not a newer one starting next year", () => {
    const r = [rev(1, "AMENDMENT", [phase(1, "2027-01-01", "2028-12-31", "999.00")]), rev(0, "ORIGINAL", [phase(1, "2025-01-01", "2028-12-31", "111.00")])];
    expect(currentMonthlyTotal(r, TODAY)).toBe("111.00");
  });
  it("falls back to highest revision when nothing is in force; null when no revisions", () => {
    expect(currentMonthlyTotal([rev(0, "ORIGINAL", [phase(1, "2024-01-01", "2025-12-31", "5.00")])], TODAY)).toBe("5.00");
    expect(currentMonthlyTotal([], TODAY)).toBeNull();
  });
});

describe("pickView", () => {
  const revs = [
    rev(2, "AMENDMENT", [phase(1, "2025-02-19", "2026-09-30", "100.00"), phase(2, "2026-10-01", "2028-12-31", "200.00")]),
    rev(0, "ORIGINAL", [phase(1, "2024-01-01", "2025-02-18", "50.00")]),
  ];
  it("falls back on unknown rev/phase", () => {
    const v = pickView(revs, TODAY, { rev: "9", phase: "7" });
    expect(v.revision?.revisionNo).toBe(2);
    expect(v.phase?.phaseNo).toBe(2);
    expect(v.isEffective).toBe(true);
  });
  it("honours rev and phase", () => {
    const v = pickView(revs, TODAY, { rev: "0", phase: "1" });
    expect(v.revision?.revisionNo).toBe(0);
    expect(v.phase?.phaseNo).toBe(1);
    expect(v.isEffective).toBe(false);
  });
  it("returns empty view", () => {
    const v = pickView([], TODAY, {});
    expect(v.revision).toBeNull();
    expect(v.phase).toBeNull();
    expect(v.effective).toBeNull();
  });
});

describe("groupServices", () => {
  it("sample contract: DF maintenance, per-type labels and subtotals", () => {
    const lines = [
      ln("DARK_FIBER", "A", "B", 2, 5.23, 1100, "11506.00"),
      ...Array.from({ length: 4 }, (_, i) => ln("BANDWIDTH", `bw${i}`, null, 2, null, 4115, "4115.00")),
      ln("SITE", "S", null, 1, null, 10000, "10000.00"),
    ];
    const g = groupServices(phase(1, "2026-01-01", "2026-12-31", "49716.00", lines), null, "c1");
    // หมวดที่มีรายการล่าสุด (SITE, lineNo 6) อยู่บนสุด
    expect(g.groups.map((x) => x.serviceType)).toEqual(["SITE", "BANDWIDTH", "DARK_FIBER"]);
    expect(g.groups.map((x) => x.no)).toEqual([1, 2, 3]);
    const df = g.groups.find((x) => x.serviceType === "DARK_FIBER")!;
    const bw = g.groups.find((x) => x.serviceType === "BANDWIDTH")!;
    const site = g.groups.find((x) => x.serviceType === "SITE")!;
    expect(df.maintenance).toBe("11750.00");
    expect(df.subtotal).toBe("23256.00");
    expect(df.rateLabel).toBe("1,100 บาท/core/km/เดือน");
    expect(df.kind).toBe("ROUTE");
    expect(bw.subtotal).toBe("16460.00");
    expect(bw.rateLabel).toBe("4,115 บาท/วงจร/2 Mbps/เดือน");
    expect(site.rateLabel).toBe("10,000 บาท/สถานที่/เดือน");
    expect(g.total).toBe("49716.00");
  });
  it("no maintenance when lines sum to total", () => {
    const lines = [ln("DARK_FIBER", "A", "B", 2, 5, 1000, "10000.00"), ln("SUBMARINE", "C", "D", 1, 10, 84219.8, "84219.80")];
    const g = groupServices(phase(1, null, null, "94219.80", lines), null, "c1");
    expect(g.groups[0].maintenance).toBeNull();
  });
  it("lump-sum lines without rate don't hide the group rateLabel", () => {
    const lines = [ln("DARK_FIBER", "A", "B", 2, 5, 1100, "11000.00"), ln("DARK_FIBER", "ค่าบำรุงรักษา", null, null, null, null, "11750.00")];
    expect(groupServices(phase(1, null, null, "22750.00", lines), null, "c1").groups[0].rateLabel).toBe("1,100 บาท/core/km/เดือน");
  });
  it("mixed DF rates give null rateLabel", () => {
    const lines = [ln("DARK_FIBER", "A", "B", 1, 1, 1100, "1100.00"), ln("DARK_FIBER", "C", "D", 1, 1, 1200, "1200.00")];
    expect(groupServices(phase(1, null, null, "2300.00", lines), null, "c1").groups[0].rateLabel).toBeNull();
  });
  it("marks rows new vs previous phase", () => {
    const prev = phase(1, null, null, "0", [ln("SUBMARINE", "A", "B", 1, 1, 1, "1.00")]);
    const cur = phase(2, null, null, "0", [ln("SUBMARINE", "A", "B", 1, 1, 1, "1.00"), ln("SUBMARINE", "ศรีราชา", "เกาะสีชัง", 1, 1, 1, "1.00")]);
    const rows = groupServices(cur, prev, "c1").groups[0].rows;
    // เรียงล่าสุดขึ้นก่อน — รายการใหม่ (lineNo 2) อยู่บนสุด
    expect(rows.map((r) => r.isNew)).toEqual([true, false]);
    expect(groupServices(cur, null, "c1").groups[0].rows.every((r) => !r.isNew)).toBe(true);
  });
});

describe("changeSummary", () => {
  it("adds, removals and monthly", () => {
    const prev = phase(1, null, null, "1197499.80", [ln("SITE", "S1", null, 1, null, 1, "1.00"), ln("SUBMARINE", "A", "B", 1, 1, 1, "1.00")]);
    const cur = phase(2, null, null, "1602449.80", [
      ln("SUBMARINE", "A", "B", 1, 1, 1, "1.00"),
      ln("SUBMARINE", "C", "D", 1, 1, 1, "1.00"),
      ln("SUBMARINE", "E", "F", 1, 1, 1, "1.00"),
      ln("SUBMARINE", "G", "H", 1, 1, 1, "1.00"),
    ]);
    const s = changeSummary(cur, prev)!;
    expect(s.added).toEqual([{ serviceType: "SUBMARINE", count: 3 }]);
    expect(s.removed).toEqual([{ serviceType: "SITE", count: 1 }]);
    expect(s.monthly).toEqual({ from: "1197499.80", to: "1602449.80" });
    expect(changeSummary(cur, null)).toBeNull();
  });
  it("counts as multiset: 2 identical circuits → 3 is one new row", () => {
    const mk = () => ln("BANDWIDTH", "A", "B", 1, null, 1, "1.00");
    const prev = phase(1, null, null, "2", [mk(), mk()]);
    const cur = phase(2, null, null, "3", [mk(), mk(), mk()]);
    expect(changeSummary(cur, prev)!.added).toEqual([{ serviceType: "BANDWIDTH", count: 1 }]);
    expect(changeSummary(cur, prev)!.removed).toEqual([]);
    const rows = groupServices(cur, prev, "c1").groups[0].rows;
    expect(rows.filter((r) => r.isNew)).toHaveLength(1);
  });
  it("same route with fewer cores / more circuits is a change, not add/remove", () => {
    const prev = phase(1, null, null, "10", [
      ln("DARK_FIBER", "A", "B", 4, 1, 1, "1.00", { quantityUnit: "CORE" }),
      ln("BANDWIDTH", "C", "D", 100, null, 1, "1.00", { quantityUnit: "MBPS", circuitCount: 1 }),
      ln("SITE", "S", null, 1, null, 1, "1.00"),
    ]);
    const cur = phase(2, null, null, "9", [
      ln("DARK_FIBER", "A", "B", 2, 1, 1, "1.00", { quantityUnit: "CORE" }),
      ln("BANDWIDTH", "C", "D", 100, null, 1, "1.00", { quantityUnit: "MBPS", circuitCount: 3 }),
      ln("SITE", "S", null, 1, null, 1, "1.00"),
    ]);
    const s = changeSummary(cur, prev)!;
    expect(s.added).toEqual([]);
    expect(s.removed).toEqual([]);
    expect(s.changed).toEqual([
      { serviceType: "DARK_FIBER", name: "A → B", deltas: [{ label: "จำนวน", unit: "core", from: 4, to: 2 }] },
      { serviceType: "BANDWIDTH", name: "C → D", deltas: [{ label: "จำนวน", unit: "วงจร", from: 1, to: 3 }] },
    ]);
  });
  it("bandwidth: speed up but fewer circuits lists both deltas", () => {
    const prev = phase(1, null, null, "1", [ln("BANDWIDTH", "C", "D", 100, null, 1, "1.00", { quantityUnit: "MBPS", circuitCount: 3 })]);
    const cur = phase(2, null, null, "1", [ln("BANDWIDTH", "C", "D", 200, null, 1, "1.00", { quantityUnit: "MBPS", circuitCount: 2 })]);
    expect(changeSummary(cur, prev)!.changed[0].deltas).toEqual([
      { label: "ความเร็ว", unit: "Mbps", from: 100, to: 200 },
      { label: "จำนวน", unit: "วงจร", from: 3, to: 2 },
    ]);
  });
  it("binding a fiber segment later is not a change", () => {
    const prev = phase(1, null, null, "1", [ln("DARK_FIBER", "a", "b", 1, 1, 1, "1.00")]);
    const cur = phase(2, null, null, "1", [ln("DARK_FIBER", "a", "b", 1, 1, 1, "1.00", { fiberSegmentId: "SEG1" })]);
    const s = changeSummary(cur, prev)!;
    expect(s.added).toEqual([]);
    expect(s.removed).toEqual([]);
  });
});

describe("previousPhase", () => {
  const revs = [rev(2, "AMENDMENT", [phase(1, null, null, "1"), phase(2, null, null, "2")]), rev(0, "ORIGINAL", [phase(1, null, null, "a"), phase(2, null, null, "b")])];
  it("same revision previous phase", () => expect(previousPhase(revs, 2, 2)?.monthlyTotal).toBe("1"));
  it("phase 1 goes to last phase of lower revision", () => expect(previousPhase(revs, 2, 1)?.monthlyTotal).toBe("b"));
  it("first of first is null", () => expect(previousPhase(revs, 0, 1)).toBeNull());
});

describe("lineKey / serviceHref", () => {
  it("normalises; segment id is not part of the key", () => {
    expect(lineKey(ln("SITE", " AbC ", " X ", 1, null, 1, "1"))).toBe("SITE|abc|x");
    expect(lineKey(ln("DARK_FIBER", "a", "b", 1, 1, 1, "1", { fiberSegmentId: "SEG1" }))).toBe("DARK_FIBER|a|b");
  });
  it("hrefs", () => {
    expect(serviceHref(ln("DARK_FIBER", "a", "b", 1, 1, 1, "1", { fiberSegmentId: "s1" }), "c1")).toBe("/fiber/s1");
    expect(serviceHref(ln("OPGW", "ศรีราชา", "b", 1, 1, 1, "1"), "c1")).toBe(`/fiber?q=${encodeURIComponent("ศรีราชา")}`);
    expect(serviceHref(ln("BANDWIDTH", "a", null, 1, null, 1, "1"), "c1")).toBe("/bandwidth?contract=c1");
    expect(serviceHref(ln("BANDWIDTH", "a", null, 1, null, 1, "1", { bandwidthRouteId: "b1" }), "c1")).toBe("/bandwidth/routes/b1");
    expect(serviceHref(ln("SITE", "ศรีราชา", null, 1, null, 1, "1"), "c1")).toBe(`/sites?q=${encodeURIComponent("ศรีราชา")}`);
    expect(serviceHref(ln("SITE", "ศรีราชา", null, 1, null, 1, "1", { siteId: "site1" }), "c1")).toBe("/sites/site1");
    expect(serviceHref(ln("CONDUIT", "a", null, 1, null, 1, "1"), "c1")).toBe("/ducts?contract=c1");
    expect(serviceHref(ln("CONDUIT", "a", null, 1, null, 1, "1", { conduitRouteId: "r1" }), "c1")).toBe("/ducts/r1");
  });
});
