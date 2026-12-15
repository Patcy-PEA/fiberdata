import { describe, expect, it } from "vitest";
import { serviceRateText } from "./document";
import { buildBillingSheet, durationText, fmtSheetDate, fmtSheetMonth, resolveBillingStart, type SheetInput, type SheetResult } from "./billing-sheet";

type Ok = Extract<SheetResult, { ok: true }>;
const ok = (r: SheetResult): Ok => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.reason}`);
  return r;
};
const row = (r: Ok, month: string) => r.rows.find((x) => x.month === month)!;

// ตัวอย่างจริง: สัญญาใหม่ อมตะ บี.กริม ระยอง 1 (ชำระ ม.ค. 2027)
const ORIGINAL: SheetInput = {
  revisionType: "ORIGINAL",
  phases: [
    {
      start: "2026-03-23",
      end: "2029-12-31",
      monthlyTotal: "48845",
      byService: { DARK_FIBER: "24730", BANDWIDTH: "4115", SITE: "20000" },
    },
  ],
  fallbackEnd: null,
  baseRevisions: null,
  billingStart: "2027-01",
  paidFrom: null,
  paidTo: null,
};

// ตัวอย่างจริง: ข้อตกลงแก้ไข ระยอง 5 — เดิม 32,345 คงที่ → ใหม่ BW 16,460 + สถานที่ 20,000
const AMEND: SheetInput = {
  revisionType: "AMENDMENT",
  phases: [
    {
      start: "2026-03-23",
      end: "2029-12-31",
      monthlyTotal: "36460",
      byService: { BANDWIDTH: "16460", SITE: "20000" },
    },
  ],
  fallbackEnd: null,
  baseRevisions: [
    {
      revisionNo: 1,
      phases: [{ phaseNo: 1, effectiveStart: "2026-03-23", effectiveEnd: "2029-12-31", monthlyTotal: "32345" }],
    },
  ],
  billingStart: "2027-01",
  paidFrom: null,
  paidTo: "2026-12-31",
};

describe("buildBillingSheet — สัญญาใหม่ (ระยอง 1)", () => {
  const r = ok(buildBillingSheet(ORIGINAL));

  it("แถวแรก 23–31 มี.ค. 2026 prorate ทีละประเภทบริการ", () => {
    const first = r.rows[0];
    expect(first).toMatchObject({ month: "2026-03", from: "2026-03-23", to: "2026-03-31", days: 9, daysInMonth: 31 });
    expect(first.amounts).toMatchObject({ DARK_FIBER: "7179.68", BANDWIDTH: "1194.68", SITE: "5806.45" });
    expect(first.charge).toBe("14180.81");
    expect(first.due).toBeNull();
    expect(first.paid).toBeNull();
  });

  it("เดือน B (ม.ค. 2027) ต้องชำระ 502,630.81 และเดือนถัดไป 48,845.00", () => {
    expect(row(r, "2027-01").due).toBe("502630.81");
    expect(row(r, "2027-02").due).toBe("48845.00");
    expect(row(r, "2026-12").due).toBeNull();
  });

  it("สรุป: ทั้งสัญญา หลักประกัน ระยะเวลา และ %", () => {
    expect(r.summary).toMatchObject({
      start: "2026-03-23",
      end: "2029-12-31",
      durationText: "3 ปี 9 เดือน 9 วัน",
      contractTotal: "2212205.81",
      guarantee: "221221.00",
      firstDueMonth: "2027-01",
      firstDue: "502630.81",
      nextMonth: "2027-02",
      normalMonthly: "48845.00",
      monthlyTotal: "48845.00",
    });
    expect(r.summary.percent.DARK_FIBER).toBe("50.63");
    expect(r.columns.map((c) => c.key)).toEqual(["DARK_FIBER", "BANDWIDTH", "SITE"]);
  });
});

describe("buildBillingSheet — ข้อตกลงแก้ไข (ระยอง 5)", () => {
  const r = ok(buildBillingSheet(AMEND));

  it("ชำระไว้ใช้ตารางของสัญญาเดิมรายเดือน (prorate เดือนแรก)", () => {
    expect(r.rows[0].charge).toBe("10585.16");
    expect(r.rows[0].paid).toBe("9390.48");
    expect(row(r, "2026-04").paid).toBe("32345.00");
    expect(row(r, "2026-12").paid).toBe("32345.00");
    expect(row(r, "2027-01").paid).toBeNull();
  });

  it("เดือน B ต้องชำระ 74,689.68 เดือนหลัง B 36,460.00", () => {
    expect(row(r, "2027-01").due).toBe("74689.68");
    expect(row(r, "2027-02").due).toBe("36460.00");
  });

  it("ทั้งสัญญา 1,651,285.16 หลักประกัน 165,129 ไม่มีคอลัมน์ DF (ศูนย์ทุกระยะ)", () => {
    expect(r.summary.contractTotal).toBe("1651285.16");
    expect(r.summary.guarantee).toBe("165129.00");
    expect(r.columns.map((c) => c.key)).toEqual(["BANDWIDTH", "SITE"]);
  });

  it("ATTACHMENT_CHANGE คิดเหมือน AMENDMENT", () => {
    const x = ok(buildBillingSheet({ ...AMEND, revisionType: "ATTACHMENT_CHANGE" }));
    expect(row(x, "2027-01").due).toBe("74689.68");
  });

  it("paidTo ว่าง = สิ้นเดือนก่อน B", () => {
    const x = ok(buildBillingSheet({ ...AMEND, paidTo: null }));
    expect(row(x, "2027-01").due).toBe("74689.68");
  });
});

describe("buildBillingSheet — ระยะของเอกสารใหม่และค่าบริการเดิม (ใช้ในหน้า 2 ของ PDF)", () => {
  it("phases: ระยะของเอกสาร พร้อมยอดต่อเดือนแยกประเภท (เรียงตามลำดับมาตรฐาน)", () => {
    const x = ok(buildBillingSheet(AMEND));
    expect(x.phases).toEqual([
      {
        start: "2026-03-23",
        end: "2029-12-31",
        monthlyTotal: "36460.00",
        percentText: "Bandwidth 45.15% · สถานที่ 54.85%",
        byService: [
          { key: "BANDWIDTH", label: "Bandwidth", amount: "16460.00", rates: [] },
          { key: "SITE", label: "สถานที่", amount: "20000.00", rates: [] },
        ],
      },
    ]);
  });

  it("phases: อัตราต่อหน่วยของแต่ละระยะดึงจากรายการในใบเสนอ (ไม่ซ้ำ เรียงน้อย→มาก) — หลายระยะอัตราไม่เหมือนกันได้", () => {
    const x = ok(
      buildBillingSheet({
        ...ORIGINAL,
        phases: [
          { start: "2026-01-01", end: "2026-06-30", monthlyTotal: "1100", byService: { DARK_FIBER: "1100" }, rates: { DARK_FIBER: ["1100"] } },
          { start: "2026-07-01", end: "2026-12-31", monthlyTotal: "1300", byService: { DARK_FIBER: "1300" }, rates: { DARK_FIBER: ["1300", "1200.5", "1300"] } },
        ],
        billingStart: "2026-02",
      }),
    );
    expect(x.phases.map((p) => p.byService[0].rates)).toEqual([["1100.00"], ["1200.50", "1300.00"]]);
  });

  it("ส่วนปรับยอด = 0 ในระยะที่ใช้คิดยอด → ไม่โผล่ในสรุป (สัดส่วน/แบ่งยอด/ยอดปกติ); ไม่เป็น 0 → แสดง", () => {
    const phases = [
      { start: "2026-01-01", end: "2026-06-30", monthlyTotal: "100", byService: { DARK_FIBER: "90" } },
      { start: "2026-07-01", end: "2026-12-31", monthlyTotal: "120", byService: { DARK_FIBER: "120" } },
    ];
    const zero = ok(buildBillingSheet({ ...ORIGINAL, phases, billingStart: "2026-07" }));
    expect(zero.summary.firstDueByService.map((x) => x.key)).toEqual(["DARK_FIBER"]);
    expect(zero.summary.normalByService.map((x) => x.key)).toEqual(["DARK_FIBER"]);
    expect(zero.summary.percentText).toBe("Dark Fiber 100.00%");
    const some = ok(buildBillingSheet({ ...ORIGINAL, phases, billingStart: "2026-02" }));
    expect(some.summary.firstDueByService.map((x) => x.key)).toEqual(["DARK_FIBER", "ADJUST"]);
    expect(some.summary.percentText).toBe("Dark Fiber 90.00% · ส่วนปรับยอด 10.00%");
  });

  it("คอลัมน์ ADJUST ใช้ชื่อที่อ่านเข้าใจ: 'ส่วนปรับยอด' (ผลต่างยอดรวมระยะกับผลรวมรายการ)", () => {
    const x = ok(
      buildBillingSheet({
        ...ORIGINAL,
        phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "100", byService: { DARK_FIBER: "90" } }],
        billingStart: "2026-02",
      }),
    );
    expect(x.columns.find((c) => c.key === "ADJUST")?.label).toBe("ส่วนปรับยอด");
  });

  it("oldPhases: ค่าบริการเดิมตามเส้นเวลาของสัญญาเดิม; แก้ค่าเอง = ช่วงเดียวตาม paidFrom–paidTo; สัญญาใหม่ = ว่าง", () => {
    expect(ok(buildBillingSheet(AMEND)).oldPhases).toEqual([{ start: "2026-03-23", end: "2029-12-31", monthly: "32345.00" }]);
    expect(ok(buildBillingSheet({ ...AMEND, paidMonthly: "30000" })).oldPhases).toEqual([{ start: "2026-03-23", end: "2026-12-31", monthly: "30000.00" }]);
    expect(ok(buildBillingSheet(ORIGINAL)).oldPhases).toEqual([]);
  });
});

describe("buildBillingSheet — เรียงประเภทบริการตามลำดับใบเสนอ (SERVICE_ORDER)", () => {
  it("ลำดับคอลัมน์และการ์ดตามลำดับมาตรฐาน ไม่ขึ้นกับลำดับที่กรอก (SITE ก่อน DARK_FIBER ในข้อมูล → DARK_FIBER ก่อน)", () => {
    const x = ok(buildBillingSheet({ ...ORIGINAL, phases: [{ ...ORIGINAL.phases[0], byService: { SITE: "20000", DARK_FIBER: "30000" }, monthlyTotal: "50000" }] }));
    expect(x.columns.map((c) => c.key)).toEqual(["DARK_FIBER", "SITE"]);
    expect(x.summary.firstDueByService.map((s) => s.key)).toEqual(["DARK_FIBER", "SITE"]);
  });
});

describe("buildBillingSheet — แก้ค่าบริการเดิมเอง (paidMonthly)", () => {
  it("ค่าที่แก้ใช้แทนค่าจากสัญญาเดิมทั้งช่วง paidFrom–paidTo (ธ.ค. ชำระไว้ 30,000 ส่วนต่าง 6,460)", () => {
    const x = ok(buildBillingSheet({ ...AMEND, paidMonthly: "30000" }));
    expect(row(x, "2026-12").paid).toBe("30000.00");
    expect(row(x, "2026-12").diff).toBe("6460.00");
    expect(row(x, "2027-01").paid).toBeNull();
  });

  it("เดือนแรกที่ตกครึ่งเดือนยัง prorate ตามวัน (23 มี.ค. = 9/31 ของ 30,000 = 8,709.68)", () => {
    expect(ok(buildBillingSheet({ ...AMEND, paidMonthly: "30000" })).rows[0].paid).toBe("8709.68");
  });

  it("แก้ค่าเอง ไม่เตือน \"ไม่พบสัญญาเดิม\" แม้ไม่มีสัญญาเดิม", () => {
    const x = ok(buildBillingSheet({ ...AMEND, baseRevisions: null, paidMonthly: "30000" }));
    expect(x.warnings).toEqual([]);
    expect(row(x, "2026-12").paid).toBe("30000.00");
  });

  it("ไม่ได้แก้ (null) = ใช้ค่าจากสัญญาเหมือนเดิม; สัญญาใหม่ไม่สนค่านี้", () => {
    expect(row(ok(buildBillingSheet({ ...AMEND, paidMonthly: null })), "2026-12").paid).toBe("32345.00");
    expect(ok(buildBillingSheet({ ...ORIGINAL, paidMonthly: "30000" })).summary.firstDue).toBe("502630.81");
  });
});

describe("buildBillingSheet — แบ่งยอดเดือนแรกตามสัดส่วนประเภทบริการของใบเสนอ", () => {
  it("แก้ไข (ระยอง 5): BW 45.15% / สถานที่ 54.85% รวมได้ 74,689.68 พอดี (เศษสตางค์ให้ส่วนที่เศษมากสุด)", () => {
    const x = ok(buildBillingSheet(AMEND));
    expect(x.summary.firstDueByService).toEqual([
      { key: "BANDWIDTH", label: "Bandwidth", percent: "45.15", amount: "33718.93" },
      { key: "SITE", label: "สถานที่", percent: "54.85", amount: "40970.75" },
    ]);
  });

  it("ยอดปกติรายเดือนแยกประเภท (normalByService): ระยอง 1 = 24,730 / 4,115 / 20,000, ระยอง 5 = 16,460 / 20,000 และรวมเท่ากับ normalMonthly", () => {
    const o = ok(buildBillingSheet(ORIGINAL));
    expect(o.summary.normalByService).toEqual([
      { key: "DARK_FIBER", label: "Dark Fiber", amount: "24730.00" },
      { key: "BANDWIDTH", label: "Bandwidth", amount: "4115.00" },
      { key: "SITE", label: "สถานที่", amount: "20000.00" },
    ]);
    const a = ok(buildBillingSheet(AMEND));
    expect(a.summary.normalByService.map((s) => s.amount)).toEqual(["16460.00", "20000.00"]);
    expect(a.summary.normalByService.reduce((t, s) => t + Number(s.amount), 0)).toBeCloseTo(Number(a.summary.normalMonthly), 2);
  });

  it("สัญญาใหม่ (ระยอง 1): 3 ประเภทรวมได้ 502,630.81 พอดี", () => {
    const x = ok(buildBillingSheet(ORIGINAL));
    expect(x.summary.firstDueByService.map((s) => s.amount)).toEqual(["254479.68", "42344.68", "205806.45"]);
    expect(x.summary.firstDue).toBe("502630.81");
  });

  it("หลายระยะ: สัดส่วนการชำระใช้อัตราของระยะที่เดือนเริ่มเรียกเก็บตกอยู่ (และบอกเลขระยะ)", () => {
    const x = ok(
      buildBillingSheet({
        ...AMEND,
        phases: [
          { start: "2026-01-01", end: "2027-12-31", monthlyTotal: "2100", byService: { DARK_FIBER: "1100", SITE: "1000" } },
          { start: "2028-01-01", end: "2029-12-31", monthlyTotal: "4000", byService: { DARK_FIBER: "3000", SITE: "1000" } },
        ],
        baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2027-12-31", monthlyTotal: "1000" }] }],
        billingStart: "2027-01",
        paidTo: "2026-12-31",
      }),
    );
    expect(x.summary.firstDueByService.map((s) => [s.key, s.percent])).toEqual([
      ["DARK_FIBER", "52.38"],
      ["SITE", "47.62"],
    ]);
    expect(x.summary.firstDuePhaseNo).toBe(1);
  });

  it("หลายระยะ: แต่ละระยะมีข้อความสัดส่วนของตัวเอง (percentText) ใช้แสดงแถวค่าบริการต่อเดือนทุกระยะ", () => {
    const x = ok(
      buildBillingSheet({
        ...AMEND,
        phases: [
          { start: "2026-01-01", end: "2027-12-31", monthlyTotal: "2100", byService: { DARK_FIBER: "1100", SITE: "1000" } },
          { start: "2028-01-01", end: "2029-12-31", monthlyTotal: "4000", byService: { DARK_FIBER: "3000", SITE: "1000" } },
        ],
        baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2027-12-31", monthlyTotal: "1000" }] }],
        billingStart: "2027-01",
        paidTo: "2026-12-31",
      }),
    );
    expect(x.phases.map((p) => p.percentText)).toEqual(["Dark Fiber 52.38% · สถานที่ 47.62%", "Dark Fiber 75.00% · สถานที่ 25.00%"]);
  });

  it("เดือนแรกถูกยกเว้น (ยอด 0) → ทุกประเภท 0.00", () => {
    const exempt = ok(
      buildBillingSheet({
        ...AMEND,
        phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "30000", byService: { SITE: "30000" } }],
        baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2026-12-31", monthlyTotal: "50000" }] }],
        billingStart: null,
        paidTo: "2026-03-31",
      }),
    );
    expect(exempt.summary.firstDueByService).toEqual([{ key: "SITE", label: "สถานที่", percent: "100.00", amount: "0.00" }]);
  });
});

describe("buildBillingSheet — ส่วนต่างรายเดือนที่ทบเข้ายอดเดือนแรก", () => {
  it("แก้ไข (ระยอง 5): diff = ค่าใหม่ − ชำระไว้ ทุกเดือนถึง B; หลัง B ว่าง; ส่วนต่างย้อนหลัง + ค่าเดือน B = ยอดเดือน B", () => {
    const x = ok(buildBillingSheet(AMEND));
    expect(row(x, "2026-04").diff).toBe("4115.00");
    expect(row(x, "2026-12").diff).toBe("4115.00");
    expect(row(x, "2027-01").diff).toBe("36460.00");
    expect(row(x, "2027-02").diff).toBeNull();
    expect(x.summary).toMatchObject({ arrears: "38229.68", arrearsFrom: "2026-03", arrearsTo: "2026-12", firstMonthCharge: "36460.00", firstDue: "74689.68" });
  });

  it("สัญญาใหม่ (ระยอง 1): ไม่มีชำระเดิม diff = ค่าบริการเต็มของเดือน ทบเข้า ม.ค. 2027", () => {
    const x = ok(buildBillingSheet(ORIGINAL));
    expect(row(x, "2026-04").diff).toBe("48845.00");
    expect(x.summary).toMatchObject({ arrears: "453785.81", firstMonthCharge: "48845.00", firstDue: "502630.81" });
  });

  it("B เป็นเดือนแรกของสัญญา: ไม่มีส่วนต่างย้อนหลัง", () => {
    const x = ok(buildBillingSheet({ ...ORIGINAL, billingStart: "2026-03" }));
    expect(x.summary).toMatchObject({ arrears: "0.00", arrearsFrom: null, arrearsTo: null });
  });
});

describe("buildBillingSheet — ยอดเดือนแรกติดลบ = ยกเว้น แล้วยกไปหักลบ", () => {
  // เดิม 50,000 → ใหม่ 30,000 ตลอดปี 2026; ชำระเดิมไว้ ม.ค.–มี.ค. (3 เดือน = 150,000); B = เม.ย.
  // ค่าใหม่ ม.ค.–เม.ย. = 120,000 → X = −30,000
  const input: SheetInput = {
    revisionType: "AMENDMENT",
    phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "30000", byService: { SITE: "30000" } }],
    fallbackEnd: null,
    baseRevisions: [
      { revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2026-12-31", monthlyTotal: "50000" }] },
    ],
    billingStart: "2026-04",
    paidFrom: null,
    paidTo: "2026-03-31",
  };
  const r = ok(buildBillingSheet(input));

  it("เดือน B = 0 หมายเหตุ EXEMPT; เดือนถัดไปหัก 30,000 → 0 หมายเหตุ OFFSET; แล้วเก็บเต็ม", () => {
    expect(row(r, "2026-04")).toMatchObject({ due: "0.00", note: "EXEMPT" });
    expect(row(r, "2026-05")).toMatchObject({ due: "0.00", note: "OFFSET" });
    expect(row(r, "2026-06")).toMatchObject({ due: "30000.00", note: null });
  });

  it("ยกยอดหลายเดือน: ติดลบมากกว่าค่า 1 เดือน หักต่อจนหมด", () => {
    // ชำระ ม.ค.–มี.ค. (150,000) แต่ B = ม.ค.? ไม่ได้ (P<B) จึงลดค่าใหม่เป็น 10,000 → X = 40,000−150,000 = −110,000
    const x = ok(
      buildBillingSheet({
        ...input,
        phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "10000", byService: { SITE: "10000" } }],
      }),
    );
    expect(row(x, "2026-04")).toMatchObject({ due: "0.00", note: "EXEMPT" });
    // ยกไป 110,000: พ.ค.–ธ.ค. = 8 เดือน × 10,000 = 80,000 หักไม่หมด → ทุกเดือนต่อมา 0 หมายเหตุ OFFSET
    expect(row(x, "2026-12")).toMatchObject({ due: "0.00", note: "OFFSET" });
  });
});

describe("buildBillingSheet — ขอบเขต", () => {
  it("B = เดือนแรกของสัญญา → ยอดเดือน B = ยอดเดือนแรก", () => {
    const r = ok(buildBillingSheet({ ...ORIGINAL, billingStart: "2026-03" }));
    expect(r.rows[0].due).toBe("14180.81");
    expect(row(r, "2026-04").due).toBe("48845.00");
  });

  it("เดือนสิ้นสุดไม่เต็มเดือน และ ก.พ. ปีอธิกวาร 29 วัน", () => {
    const r = ok(
      buildBillingSheet({
        ...ORIGINAL,
        phases: [{ start: "2028-01-01", end: "2028-02-15", monthlyTotal: "29000", byService: { SITE: "29000" } }],
        billingStart: "2028-01",
      }),
    );
    expect(row(r, "2028-02")).toMatchObject({ from: "2028-02-01", to: "2028-02-15", days: 15, daysInMonth: 29 });
    expect(row(r, "2028-02").amounts.SITE).toBe("15000.00");
    expect(r.summary.durationText).toBe("1 เดือน 15 วัน");
  });

  it("หลายระยะ + ยอดต่างจากผลรวมรายการ → คอลัมน์ ADJUST และผลรวมคอลัมน์ = ยอดระยะ", () => {
    const r = ok(
      buildBillingSheet({
        ...ORIGINAL,
        phases: [
          { start: "2026-01-01", end: "2026-06-30", monthlyTotal: "100", byService: { DARK_FIBER: "90" } },
          { start: "2026-07-01", end: "2026-12-31", monthlyTotal: "120", byService: { DARK_FIBER: "120" } },
        ],
        billingStart: "2026-02",
      }),
    );
    expect(r.columns.map((c) => c.key)).toEqual(["DARK_FIBER", "ADJUST"]);
    expect(row(r, "2026-03")).toMatchObject({ charge: "100.00", amounts: { DARK_FIBER: "90.00", ADJUST: "10.00" } });
    expect(row(r, "2026-09")).toMatchObject({ charge: "120.00", amounts: { DARK_FIBER: "120.00", ADJUST: "0.00" } });
    expect(r.summary.contractTotal).toBe("1320.00");
  });

  it("ระยะสุดท้ายไม่มีวันสิ้นสุด ใช้ fallbackEnd", () => {
    const r = ok(
      buildBillingSheet({
        ...ORIGINAL,
        phases: [{ start: "2026-01-01", end: null, monthlyTotal: "100", byService: { SITE: "100" } }],
        fallbackEnd: "2026-03-31",
        billingStart: "2026-01",
      }),
    );
    expect(r.summary.end).toBe("2026-03-31");
    expect(r.summary.contractTotal).toBe("300.00");
  });
});

describe("buildBillingSheet — ข้อมูลไม่พร้อมต้องไม่ crash", () => {
  const bad = (patch: Partial<SheetInput>) => buildBillingSheet({ ...ORIGINAL, ...patch });
  it.each([
    ["ไม่มีวันเริ่ม", { phases: [{ ...ORIGINAL.phases[0], start: null }] }],
    ["ไม่มีระยะเลย", { phases: [] }],
    ["ไม่มีวันสิ้นสุดและไม่มี fallback", { phases: [{ ...ORIGINAL.phases[0], end: null }], fallbackEnd: null }],
    ["ยังไม่เลือก B", { billingStart: null }],
    ["B ก่อนวันเริ่ม", { billingStart: "2026-02" }],
    ["B หลังวันสิ้นสุด", { billingStart: "2030-01" }],
    ["ระยะซ้อนกัน", { phases: [ORIGINAL.phases[0], ORIGINAL.phases[0]] }],
  ] as [string, Partial<SheetInput>][])("%s → ok:false พร้อมเหตุผล", (_n, patch) => {
    const r = bad(patch);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason.length).toBeGreaterThan(5);
  });

  it("แก้ไข: paidTo ก่อน paidFrom → ok:false; สัญญาใหม่ไม่สนใจ paidFrom/paidTo", () => {
    expect(buildBillingSheet({ ...AMEND, paidFrom: "2026-06-01", paidTo: "2026-05-31" }).ok).toBe(false);
    expect(buildBillingSheet({ ...ORIGINAL, paidFrom: "2026-06-01", paidTo: "2030-01-31" }).ok).toBe(true);
  });
});

describe("buildBillingSheet — ช่วงวันที่ชำระค่าบริการเดิม (paidFrom–paidTo)", () => {
  // ชำระเดิม 9,390.48 (มี.ค.) + 8×32,345 (เม.ย.–พ.ย.) + ธ.ค. 15/31 = 283,801.29; ค่าใหม่ถึง ม.ค. 2027 = 375,185.16
  it("paidTo กลางเดือน: เดือน B อัตโนมัติ = เดือนถัดไป, เดือนสุดท้ายที่ชำระ prorate ตามวัน", () => {
    const x = ok(buildBillingSheet({ ...AMEND, billingStart: null, paidTo: "2026-12-15" }));
    expect(x.summary.firstDueMonth).toBe("2027-01");
    expect(row(x, "2026-12").paid).toBe("15650.81");
    expect(row(x, "2026-12").due).toBeNull();
    expect(row(x, "2027-01").due).toBe("91383.87");
  });

  it("paidFrom หลังวันเริ่มเอกสาร: ช่วงก่อนหน้านั้นไม่นับว่าชำระ", () => {
    const x = ok(buildBillingSheet({ ...AMEND, paidFrom: "2026-04-01" }));
    expect(row(x, "2026-03").paid).toBe("0.00");
    expect(row(x, "2027-01").due).toBe("84080.16");
  });

  it("แก้ไข: เลือกเดือนเริ่มเรียกเก็บเองได้ (ใช้แทนค่าอัตโนมัติเดือนถัดจาก paidTo)", () => {
    const x = ok(buildBillingSheet({ ...AMEND, billingStart: "2027-05" }));
    expect(x.summary.firstDueMonth).toBe("2027-05");
    // เดือน ม.ค.–เม.ย. 2027 ไม่มียอดชำระไว้ (หลัง paidTo) → ส่วนต่างเต็มยอดใหม่ ทบเข้าเดือน พ.ค.
    expect(row(x, "2027-01").paid).toBeNull();
    expect(row(x, "2027-01").diff).toBe(row(x, "2027-01").charge);
  });

  it("แก้ไข: ไม่เลือกเอง (billingStart ว่าง) ใช้เดือนถัดจาก paidTo", () => {
    const x = ok(buildBillingSheet({ ...AMEND, billingStart: null }));
    expect(x.summary.firstDueMonth).toBe("2027-01");
  });

  it("แก้ไข: ไม่มีทั้ง paidTo และ billingStart → ok:false", () => {
    expect(buildBillingSheet({ ...AMEND, billingStart: null, paidTo: null }).ok).toBe(false);
  });

  it("resolveBillingStart: แก้ไข = เดือนถัดจาก paidTo, สัญญาใหม่ = billingStart", () => {
    expect(resolveBillingStart({ ...AMEND, billingStart: null, paidTo: "2026-12-31" })).toBe("2027-01");
    expect(resolveBillingStart({ ...AMEND, billingStart: null, paidTo: "2026-12-01" })).toBe("2027-01");
    expect(resolveBillingStart({ ...AMEND, billingStart: "2027-05", paidTo: "2026-12-31" })).toBe("2027-05");
    expect(resolveBillingStart({ ...ORIGINAL, paidTo: "2026-12-31" })).toBe("2027-01");
    expect(resolveBillingStart({ ...ORIGINAL, billingStart: null })).toBeNull();
  });
});

describe("รูปแบบวันที่", () => {
  it("เป็น พ.ศ. ตัวย่อเดือนไทย", () => {
    expect(fmtSheetDate("2026-03-23")).toBe("23 มี.ค. 2569");
    expect(fmtSheetMonth("2027-01")).toBe("ม.ค. 2570");
  });
});

describe("serviceRateText — อัตราต่อหน่วยของระยะ (ใช้แสดงแยกระยะ)", () => {
  it("1 อัตรา = อัตรา + หน่วยตามประเภทบริการ; หลายอัตรา = ช่วงต่ำ–สูง; ไม่มี = ขีด; ส่วนปรับยอด = คำอธิบาย", () => {
    expect(serviceRateText("DARK_FIBER", ["1100.00"])).toBe("1,100.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน");
    expect(serviceRateText("SUBMARINE", ["6500.00"])).toBe("6,500.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน");
    expect(serviceRateText("DARK_FIBER", ["1100.00", "1300.00"])).toBe("หลายอัตรา (1,100.00 – 1,300.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน)");
    expect(serviceRateText("SITE", [])).toBe("—");
    expect(serviceRateText("ADJUST", [])).toBe("ผลต่างระหว่างยอดรวมของระยะกับผลรวมรายการ");
  });
});

describe("durationText — ระยะเวลานับรวมวันสุดท้าย", () => {
  it("ครบ 1 ปีพอดี", () => expect(durationText("2026-01-01", "2026-12-31")).toBe("1 ปี"));
  it("1 เดือนพอดี", () => expect(durationText("2026-01-01", "2026-01-31")).toBe("1 เดือน"));
  it("ข้ามปี ตกกลางเดือน", () => expect(durationText("2026-03-23", "2031-12-31")).toBe("5 ปี 9 เดือน 9 วัน"));
});

describe("durationText — นับตามตารางรายเดือน (ปฏิทิน)", () => {
  it("ต้นเดือนที่เป็นวันเดียว (30 ก.ย.) + เดือนเต็มถึง ธ.ค. 2029 = 3 ปี 3 เดือน 1 วัน", () =>
    expect(durationText("2026-09-30", "2029-12-31")).toBe("3 ปี 3 เดือน 1 วัน"));
  it("เริ่มกลางเดือนและจบในเดือนเดียวกัน นับวันรวมทั้งสองวัน", () => expect(durationText("2026-03-10", "2026-03-20")).toBe("11 วัน"));
  it("ต้นเดือนถึงกลางเดือนถัดไป", () => expect(durationText("2026-01-01", "2026-02-15")).toBe("1 เดือน 15 วัน"));
});
