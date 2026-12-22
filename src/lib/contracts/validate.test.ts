import { describe, expect, it } from "vitest";
import { effectivePhaseIndex, planCores } from "./cores";
import { GUARANTEE_TYPE_LABEL } from "./labels";
import { formatContractNoInput, formatDmyInput } from "./validate";

describe("formatContractNoInput — เลขที่สัญญาพิมพ์ปีต่อท้ายได้เลย", () => {
  it("ปี พ.ศ. ต่อท้ายเลขที่ → แทรก /", () => {
    expect(formatContractNoInput("บ.22568")).toBe("บ.2/2568");
    expect(formatContractNoInput("บ.12569")).toBe("บ.1/2569");
    expect(formatContractNoInput("บ.1232569")).toBe("บ.123/2569");
  });
  it("ยังไม่ถึงปี / มี / แล้ว / ไม่ใช่ปี → คงเดิม", () => {
    expect(formatContractNoInput("บ.2256")).toBe("บ.2256");
    expect(formatContractNoInput("บ.2/2569")).toBe("บ.2/2569");
    expect(formatContractNoInput("บ.12325")).toBe("บ.12325");
    expect(formatContractNoInput("บ.2")).toBe("บ.2");
  });
});

describe("formatDmyInput — พิมพ์วันที่แบบไม่ต้องใส่ /", () => {
  it("ตัวเลขล้วนแทรก / ให้เอง", () => {
    expect(formatDmyInput("1")).toBe("1");
    expect(formatDmyInput("11022")).toBe("11/02/2");
    expect(formatDmyInput("11022569")).toBe("11/02/2569");
    expect(formatDmyInput("110225699")).toBe("11/02/2569");
  });
  it("ยึดตาม / ที่พิมพ์เอง และลบ / แล้วยังถูก", () => {
    expect(formatDmyInput("1/2/2569")).toBe("1/2/2569");
    expect(formatDmyInput("11/")).toBe("11/");
    expect(formatDmyInput("11")).toBe("11");
    expect(formatDmyInput("11/025")).toBe("11/02/5");
  });
  it("ตัดอักษรที่ไม่ใช่ตัวเลข", () => {
    expect(formatDmyInput("ab")).toBe("");
  });
});
import {
  computeLine,
  computePhase,
  contractValueWith,
  emptyLine,
  orderLinesBySection,
  parseCoreNumbers,
  parseDmyBE,
  parseHeader,
  parseRevision,
  suggestedGuarantee,
  toDmyBE,
  type LineDraft,
  type GuaranteeDraft, type RevisionDraft,
} from "./validate";

const line = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine(o.serviceType ?? ""), ...o });

describe("วันที่ พ.ศ.", () => {
  it("แปลงไป-กลับ และปฏิเสธวันที่ไม่มีจริง", () => {
    expect(parseDmyBE("1/10/2568")).toBe("2025-10-01");
    expect(parseDmyBE("29/02/2571")).toBe("2028-02-29");
    expect(parseDmyBE("29/02/2569")).toBeNull();
    expect(parseDmyBE("2025-10-01")).toBeNull();
    expect(toDmyBE("2028-12-31")).toBe("31/12/2571");
  });
  it("เลข core", () => {
    expect(parseCoreNumbers("12, 14 16,19")).toEqual([12, 14, 16, 19]);
    expect(parseCoreNumbers("")).toEqual([]);
    expect(parseCoreNumbers("4, x")).toBeNull();
  });
});

// บ.2/2569 — รายการจริงจาก REQUIREMENTS §6
const b2_2569 = [
  line({ serviceType: "DARK_FIBER", origin: "สฟฟ.แรงสูงบุรีรัมย์", destination: "สฟฟ.บุรีรัมย์ 1", quantity: "2", distanceKm: "1.015" }),
  line({ serviceType: "DARK_FIBER", origin: "สฟฟ.บุรีรัมย์ 2", destination: "ODF Outdoor", quantity: "4", distanceKm: "10.347" }),
  line({ serviceType: "BANDWIDTH", origin: "บุรีรัมย์ 1", destination: "บุรีรัมย์ 2", quantity: "4" }),
  line({ serviceType: "BANDWIDTH", origin: "บุรีรัมย์ 2", destination: "สนญ.", quantity: "2" }),
  line({ serviceType: "BANDWIDTH", origin: "บุรีรัมย์ 2", destination: "สาขารังสิต", quantity: "2" }),
  line({ serviceType: "SITE", origin: "สฟฟ.บุรีรัมย์ 1", quantity: "1" }),
  line({ serviceType: "SITE", origin: "สฟฟ.บุรีรัมย์ 2", quantity: "2" }),
];

describe("คำนวณยอด", () => {
  it("รายการตามสูตร", () => {
    expect(computeLine(b2_2569[1])!.toFixed(2)).toBe("45526.80");
    expect(computeLine(b2_2569[2])!.toFixed(2)).toBe("8230.00");
    expect(computeLine(line({ serviceType: "DARK_FIBER", quantity: "2" }))).toBeNull(); // ไม่มีระยะทาง
  });
  it("บ.2/2569 รวม 94,219.80/เดือน (Σcore×km ≥ 30 ไม่มีส่วนเพิ่ม)", () => {
    const r = computePhase(b2_2569);
    expect(r.total.toFixed(2)).toBe("94219.80");
    expect(r.adssAdjustment.isZero()).toBe(true);
  });
  it("ขั้นต่ำ ADSS: 2 core × 10 km → 33,000 (ส่วนเพิ่ม 11,000)", () => {
    const r = computePhase([line({ serviceType: "DARK_FIBER", origin: "A", quantity: "2", distanceKm: "10" })]);
    expect(r.total.toFixed(2)).toBe("33000.00");
    expect(r.adssAdjustment.toFixed(2)).toBe("11000.00");
  });
  it("กรอกยอดเองแทนสูตร", () => {
    expect(computePhase([line({ serviceType: "SITE", origin: "A", quantity: "1", monthlyAmount: "12,345.60" })]).total.toFixed(2)).toBe("12345.60");
  });
  it("ใช้ร่วม: หารยอดเต็มด้วยจำนวนบริษัทจริง", () => {
    const df = line({ serviceType: "DARK_FIBER", quantity: "4", distanceKm: "13.717", sharedWith: ["c2"] });
    expect(computeLine(df)!.toFixed(2)).toBe("30177.40");
    expect(computeLine({ ...df, sharedWith: ["c2", "c3"] })!.toFixed(2)).toBe("20118.27");
    expect(computeLine({ ...df, sharedWith: [] })!.toFixed(2)).toBe("60354.80");
    expect(computeLine(line({ serviceType: "BANDWIDTH", quantity: "12", sharedWith: ["c2"] }))!.toFixed(2)).toBe("12345.00");
  });
  it("บ.7/2569 แถว Dark Fiber ใช้ร่วม 2 ราย รวม 44,205.70", () => {
    const rows = [
      line({ serviceType: "DARK_FIBER", quantity: "4", distanceKm: "13.717", sharedWith: ["c2"] }),
      line({ serviceType: "DARK_FIBER", quantity: "6", distanceKm: "4.145", sharedWith: ["c2"] }),
      line({ serviceType: "DARK_FIBER", quantity: "2", distanceKm: "0.318", sharedWith: ["c2"] }),
    ];
    expect(computePhase(rows).total.toFixed(2)).toBe("44205.70");
  });
  it("ส่วนเพิ่ม ADSS ภายใต้การใช้ร่วม", () => {
    const df = (q: string, km: string, o: Partial<LineDraft> = {}) => line({ serviceType: "DARK_FIBER", quantity: q, distanceKm: km, ...o });
    // (a) ใช้ร่วมทุกแถว Σ<30: ส่วนเพิ่ม 11,000 ÷ 2
    const a = computePhase([df("2", "10", { sharedWith: ["c2"] })]);
    expect(a.adssAdjustment.toFixed(2)).toBe("5500.00");
    expect(a.total.toFixed(2)).toBe("16500.00");
    // (b) ปนกัน: ส่วนเพิ่มไม่หาร
    const b = computePhase([df("1", "10", { sharedWith: ["c2"] }), df("1", "10")]);
    expect(b.adssAdjustment.toFixed(2)).toBe("11000.00");
    expect(b.total.toFixed(2)).toBe("27500.00");
    // (c) กรอกยอดเอง (ครึ่งราคา) Σ>=30: ไม่มีส่วนเพิ่ม
    const c = computePhase([df("4", "13.717", { sharedWith: ["c2"], monthlyAmount: "30177.40" }), df("6", "4.145", { sharedWith: ["c2"], monthlyAmount: "13678.50" })]);
    expect(c.adssAdjustment.toFixed(2)).toBe("0.00");
    expect(c.total.toFixed(2)).toBe("43855.90");
    // (d) ใช้ร่วมทุกแถว n เท่ากัน (2 ราย) → หาร; (e) n ต่างกัน → ไม่หาร
    const d = computePhase([df("1", "10", { sharedWith: ["c2", "c3"] }), df("1", "10", { sharedWith: ["c2", "c3"] })]);
    expect(d.adssAdjustment.toFixed(2)).toBe("3666.67");
    const e = computePhase([df("1", "10", { sharedWith: ["c2"] }), df("1", "10", { sharedWith: ["c2", "c3"] })]);
    expect(e.adssAdjustment.toFixed(2)).toBe("11000.00");
  });
  it("แต่ละแถวหารด้วย n ของตัวเอง", () => {
    const bw = (sharedWith: string[]) => line({ serviceType: "BANDWIDTH", origin: "A", quantity: "12", sharedWith });
    const rows = [bw(["c2"]), bw(["c2", "c3"]), bw([])];
    expect(computeLine(rows[0])!.toFixed(2)).toBe("12345.00");
    expect(computeLine(rows[1])!.toFixed(2)).toBe("8230.00");
    expect(computeLine(rows[2])!.toFixed(2)).toBe("24690.00");
    expect(computePhase(rows).total.toFixed(2)).toBe("45265.00");
  });
  it("ยอดกำหนดเองคือยอดสุดท้าย ไม่หารซ้ำ", () => {
    expect(computePhase([line({ serviceType: "SITE", origin: "A", quantity: "1", sharedWith: ["c2"], monthlyAmount: "12,345.00" })]).total.toFixed(2)).toBe("12345.00");
  });
  it("มูลค่าทั้งสัญญา + หลักประกัน 10% ปัดขึ้น", () => {
    const total = contractValueWith([], { revisionNo: 0, phases: [{ phaseNo: 1, effectiveStart: "2025-10-01", effectiveEnd: "2028-12-31", monthlyTotal: "94219.80" }] });
    expect(total!.toFixed(2)).toBe("3674572.20");
    expect(suggestedGuarantee(total)!.toFixed(2)).toBe("367458.00");
  });
});

const draft = (o: Partial<RevisionDraft> = {}): RevisionDraft => ({
  revisionType: "ORIGINAL",
  signedDate: "11/02/2569",
  documentRefs: "สัญญาเลขที่ บ.2/2569",
  note: "",
  guaranteeAmount: "",
  phases: [{ effectiveStart: "01/10/2568", effectiveEnd: "31/12/2571", lines: b2_2569 }],
  ...o,
});

describe("parseRevision", () => {
  it("ข้อมูลครบ → บันทึกได้ พร้อมยอดระยะและหน่วย", () => {
    const r = parseRevision(draft());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.signedDate).toBe("2026-02-11");
    expect(r.data.phases[0].monthlyTotal).toBe("94219.80");
    expect(r.data.phases[0].lines[0]).toMatchObject({ lineNo: 1, quantityUnit: "CORE", monthlyAmount: "2233.00", distanceKm: "1.015" });
    expect(r.data.phases[0].lines[5]).toMatchObject({ quantityUnit: "CABINET", monthlyAmount: "10000.00" });
  });
  it("error ราย path", () => {
    const r = parseRevision(
      draft({
        phases: [
          { effectiveStart: "01/10/2568", effectiveEnd: "31/12/2568", lines: [line({ serviceType: "DARK_FIBER", origin: "", quantity: "2", coreNumbers: "1, 2, 3" })] },
          { effectiveStart: "15/12/2568", effectiveEnd: "31/12/2569", lines: [line({})] },
        ],
      }),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toMatchObject({
      "phases.0.lines.0.origin": expect.any(String),
      "phases.0.lines.0.distanceKm": "ระบุระยะทาง (km)",
      "phases.0.lines.0.coreNumbers": "ระบุเลข core ได้ไม่เกิน 2 core",
      "phases.1.effectiveStart": "ต้องเริ่มหลังระยะที่ 1 สิ้นสุด",
      "phases.1.lines.0.serviceType": "เลือกประเภทบริการ",
    });
  });
  it("ใช้ร่วมรายแถว: Dark Fiber ต้องมีปลายทาง, Bandwidth ไม่ต้อง", () => {
    const ph = (lines: LineDraft[]) => [{ effectiveStart: "01/10/2568", effectiveEnd: "31/12/2571", lines }];
    const shared = line({ serviceType: "DARK_FIBER", origin: "A", destination: "B", quantity: "2", distanceKm: "10", sharedWith: ["c2", " c2 ", ""] });
    const r2 = parseRevision(draft({ phases: ph([line({ serviceType: "DARK_FIBER", origin: "A", quantity: "2", distanceKm: "10" })]) }));
    expect(r2).toMatchObject({ ok: false, errors: { "phases.0.lines.0.destination": "ระบุปลายทาง" } });
    expect(parseRevision(draft({ phases: ph([line({ serviceType: "BANDWIDTH", origin: "A", quantity: "4" })]) })).ok).toBe(true);
    const r3 = parseRevision(draft({ phases: ph([shared, line({ serviceType: "BANDWIDTH", origin: "A", quantity: "4", sharedWith: ["c3", "c2"] })]) }));
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.data.sharedWith).toEqual(["c2", "c3"]);
    expect(r3.data.phases[0].lines[0]).toMatchObject({ sharedWith: ["c2"], shareRatio: "0.5", monthlyAmount: "11000.00" });
    expect(r3.data.phases[0].lines[1]).toMatchObject({ sharedWith: ["c3", "c2"], shareRatio: "0.333333" });
    const plain = parseRevision(draft({ phases: ph([line({ serviceType: "BANDWIDTH", origin: "A", quantity: "4" })]) }));
    expect(plain.ok && plain.data.phases[0].lines[0]).toMatchObject({ sharedWith: [], shareRatio: null });
    expect(plain.ok && plain.data.sharedWith).toEqual([]);
    const typed = line({ serviceType: "SITE", origin: "A", quantity: "1", sharedWith: ["c2"], monthlyAmount: "12,345.00" });
    const r4 = parseRevision(draft({ phases: ph([typed]) }));
    expect(r4.ok && r4.data.phases[0].lines[0].monthlyAmount).toBe("12345.00");
  });
  it("ลำดับรายการตามหมวดที่เพิ่มก่อน", () => {
    const [bw1, df1, bw2, site1, df2] = [
      line({ serviceType: "BANDWIDTH", origin: "1" }),
      line({ serviceType: "DARK_FIBER", origin: "2" }),
      line({ serviceType: "BANDWIDTH", origin: "3" }),
      line({ serviceType: "SITE", origin: "4" }),
      line({ serviceType: "DARK_FIBER", origin: "5" }),
    ];
    expect(orderLinesBySection([bw1, df1, bw2, site1, df2])).toEqual([bw1, bw2, df1, df2, site1]);
    const none = line({});
    expect(orderLinesBySection([none, df1, bw1])).toEqual([df1, bw1, none]);
  });
  it("หัวสัญญา: รูปแบบเลขที่ และค่าตั้งต้น", () => {
    const ok = parseHeader({ contractNo: "บ. 2/2569", customerId: "c", guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "" });
    expect(ok).toMatchObject({ ok: true, data: { contractNo: "บ.2/2569", autoRenewYears: 3, paymentDays: 45, regionIds: [] } });
    expect(parseHeader({ contractNo: "2/2569", customerId: "", guaranteeType: "", regionIds: [], autoRenewYears: "", paymentDays: "0", note: "" })).toMatchObject({
      ok: false,
      errors: { contractNo: expect.any(String), customerId: expect.any(String), paymentDays: expect.any(String) },
    });
  });
  it("หัวสัญญา: หลักประกันเป็นเงินสดได้ และมีชื่อเรียกในรายการประเภท", () => {
    const cash = parseHeader({ contractNo: "บ.3/2569", customerId: "c", guaranteeType: "CASH", regionIds: [], autoRenewYears: "", paymentDays: "", note: "" });
    expect(cash).toMatchObject({ ok: true, data: { guaranteeType: "CASH" } });
    expect(GUARANTEE_TYPE_LABEL.CASH).toBe("เงินสด");
  });
});

describe("หลักประกันหลายรายการ", () => {
  const g = (o: Partial<GuaranteeDraft> = {}): GuaranteeDraft => ({ type: "CASH", amount: "100,000", validFrom: "01/10/2568", validTo: "30/09/2569", note: "", ...o });

  it("เงินสด + e-LG รวมยอดเป็นหลักประกันของฉบับ (แทนช่องยอดเดิม)", () => {
    const r = parseRevision(draft({ guaranteeAmount: "5", guarantees: [g(), g({ type: "E_LG", amount: "250000.50", validTo: "31/12/2570" })] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.guaranteeAmount).toBe("350000.50");
    expect(r.data.guarantees.map((x) => [x.type, x.amount, x.validFrom, x.validTo])).toEqual([
      ["CASH", "100000.00", "2025-10-01", "2026-09-30"],
      ["E_LG", "250000.50", "2025-10-01", "2027-12-31"],
    ]);
  });

  it("ไม่มีรายการ → ใช้ช่องยอดเดิม (สัญญาเก่า)", () => {
    const r = parseRevision(draft({ guaranteeAmount: "1,000" }));
    expect(r.ok && [r.data.guaranteeAmount, r.data.guarantees.length]).toEqual(["1000.00", 0]);
  });

  it("หลักประกันไม่บังคับ: แถวไม่ครบ (ไม่เลือกประเภท / ยอดว่าง / ไม่มีวันเริ่ม) ข้ามไป · วันสิ้นสุดก่อนวันเริ่มยังเป็น error", () => {
    const r = parseRevision(draft({ guarantees: [g({ type: "", amount: "" }), g({ validFrom: "01/10/2569", validTo: "01/10/2568" }), g({ validFrom: "" })] }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).filter((k) => k.startsWith("guarantees."))).toEqual(["guarantees.1.validTo"]);
    const ok = parseRevision(draft({ guarantees: [g({ type: "", amount: "" }), g({ validFrom: "" })] }));
    expect(ok.ok && ok.data.guarantees).toEqual([]);
  });
});

describe("planCores", () => {
  const ex = (id: string, coreNumber: number | null, segmentId = "S") => ({ id, segmentId, coreNumber, status: coreNumber ? "IN_USE" : "PENDING" });

  it("สัญญาใหม่: เลขที่ระบุ → จอง core ว่าง, ที่เหลือ → รอระบุ", () => {
    expect(planCores([], [{ key: "a", segmentId: "S", cores: 4, coreNumbers: [4, 11] }])).toEqual({
      relink: [],
      claim: [
        { segmentId: "S", coreNumber: 4, key: "a" },
        { segmentId: "S", coreNumber: 11, key: "a" },
      ],
      createPending: [{ segmentId: "S", key: "a", count: 2 }],
      release: [],
      remove: [],
    });
  });

  it("แก้ไขสัญญา: ย้าย core เดิมมาผูกรายการใหม่ (เลขตรงก่อน) แล้วเพิ่มรอระบุส่วนที่ขาด", () => {
    const p = planCores([ex("c4", 4), ex("c11", 11), ex("p1", null)], [{ key: "a", segmentId: "S", cores: 4, coreNumbers: [11] }]);
    expect(p.relink).toEqual([
      { id: "c11", key: "a" },
      { id: "c4", key: "a" },
      { id: "p1", key: "a" },
    ]);
    expect(p.createPending).toEqual([{ segmentId: "S", key: "a", count: 1 }]);
    expect(p.release).toEqual([]);
  });

  it("ลดจำนวน/เลิกเส้นทาง: core มีเลขคืนเป็นว่าง รอระบุลบทิ้ง", () => {
    const p = planCores([ex("c4", 4), ex("p1", null), ex("x1", 7, "T")], [{ key: "a", segmentId: "S", cores: 1, coreNumbers: [4] }]);
    expect(p.relink).toEqual([{ id: "c4", key: "a" }]);
    expect(p.remove).toEqual(["p1"]);
    expect(p.release).toEqual(["x1"]);
  });

  it("ระยะที่มีผล", () => {
    const ph = [
      { effectiveStart: "2025-02-19", effectiveEnd: "2026-09-30" },
      { effectiveStart: "2026-10-01", effectiveEnd: "2028-12-31" },
    ];
    expect(effectivePhaseIndex(ph, "2026-11-10")).toBe(1);
    expect(effectivePhaseIndex(ph, "2024-01-01")).toBe(0);
    expect(effectivePhaseIndex(ph, "2030-01-01")).toBe(1);
  });
});

describe("หลักประกันไม่มีวันหมดอายุ", () => {
  it("เลือกไม่มีวันหมดอายุ → บันทึกได้ โดยไม่ต้องกรอกวันถึง และ validTo เป็น null", () => {
    const r = parseRevision(draft({ guarantees: [{ type: "CASH", amount: "50000", validFrom: "01/10/2568", validTo: "", noExpiry: true, note: "" }] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.guarantees).toEqual([{ id: null, type: "CASH", amount: "50000.00", validFrom: "2025-10-01", validTo: null, note: null }]);
  });

  it("ไม่เลือกไม่มีวันหมดอายุ และไม่กรอกวันถึง → ข้ามแถวนั้น", () => {
    const r = parseRevision(draft({ guarantees: [{ type: "CASH", amount: "50000", validFrom: "01/10/2568", validTo: "", noExpiry: false, note: "" }] }));
    expect(r.ok && r.data.guarantees).toEqual([]);
  });
});
