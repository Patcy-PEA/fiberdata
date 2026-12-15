/**
 * ตารางคำนวณค่าบริการ (เอกสารแนบส่ง กปร.) — ฟังก์ชันบริสุทธิ์ ไม่แตะ DB ใช้ซ้ำทั้งหน้าจอ PDF และ Excel
 * สูตรและตัวเลข golden: docs/superpowers/specs/2026-12-14-quotation-billing-sheet-design.md
 */
import { SERVICE_ORDER } from "@/lib/contracts/labels";
import {
  D,
  addDays,
  buildTimeline,
  daysInMonth,
  diffDays,
  guaranteeAmount,
  lastDayOf,
  monthlySchedule,
  nextMonth,
  round2,
  sum,
  yearMonthOf,
  type ISODate,
  type Money,
  type RateSegment,
  type RevisionInput,
  type YearMonth,
} from "@/lib/billing";

export type SheetInput = {
  revisionType: "ORIGINAL" | "AMENDMENT" | "ATTACHMENT_CHANGE";
  /** ระยะของเอกสารนี้ (ตามลำดับ) — byService = ผลรวม monthlyAmount ของรายการในระยะ แยกตาม serviceType */
  phases: { start: ISODate | null; end: ISODate | null; monthlyTotal: string; byService: Record<string, string>; /** อัตราต่อหน่วยของรายการในระยะ แยกตาม serviceType (ดึงจากใบเสนอ) */ rates?: Record<string, string[]> }[];
  /** วันสิ้นสุดของระยะที่ว่าง (contractEnd หรือ base.endDate) */
  fallbackEnd: ISODate | null;
  /** ฉบับก่อนหน้าของสัญญาเดิม (ไม่ใช่ ORIGINAL) */
  baseRevisions: RevisionInput[] | null;
  /** B — เดือนที่คาดว่าจะเริ่มเรียกเก็บ */
  billingStart: YearMonth | null;
  /** วันเริ่มนับค่าบริการเดิมที่ชำระไว้ (null = วันเริ่มของเอกสารนี้) */
  paidFrom: ISODate | null;
  /** วันสิ้นสุดค่าบริการเดิมที่ชำระไว้ (null = สิ้นเดือนก่อน B) — แก้ไข/แนบท้าย: B = เดือนถัดจากเดือนของวันนี้อัตโนมัติ */
  paidTo: ISODate | null;
  /** ผู้ใช้แก้ค่าบริการเดิม/เดือนเอง (ใช้แทนค่าจากสัญญาเดิมทั้งช่วง paidFrom–paidTo); null = ใช้ค่าจากสัญญา */
  paidMonthly?: string | null;
};

/** key = serviceType | "ADJUST" */
export type SheetColumn = { key: string; label: string };
export type SheetRow = {
  month: YearMonth;
  from: ISODate;
  to: ISODate;
  days: number;
  daysInMonth: number;
  amounts: Record<string, string>;
  charge: string;
  paid: string | null;
  /** ส่วนต่างของเดือน = ค่าใหม่ − ชำระไว้ (เฉพาะเดือนถึง B — ทบรวมชำระในเดือน B); หลัง B = null */
  diff: string | null;
  due: string | null;
  note: "EXEMPT" | "OFFSET" | null;
};
export type SheetSummary = {
  start: ISODate;
  end: ISODate;
  durationText: string;
  monthlyTotal: string;
  percent: Record<string, string>;
  contractTotal: string;
  guarantee: string;
  firstDueMonth: YearMonth | null;
  firstDue: string | null;
  /** ส่วนต่างย้อนหลังที่ทบเข้าเดือน B (Σ diff ก่อนเดือน B) และช่วงเดือนที่ทบ; ค่าบริการเดือน B แยกต่างหาก */
  arrears: string;
  arrearsFrom: YearMonth | null;
  arrearsTo: YearMonth | null;
  firstMonthCharge: string;
  nextMonth: YearMonth | null;
  normalMonthly: string;
  /** ยอดปกติรายเดือน (ตั้งแต่เดือนถัดจาก B) แยกตามประเภทบริการ — รวมเท่ากับ normalMonthly */
  normalByService: { key: string; label: string; amount: string }[];
  /** สัดส่วนต่อเดือนเป็นข้อความ เช่น "Dark Fiber 80.71% · Bandwidth 9.78%" (ไม่รวมส่วนปรับยอดที่เป็น 0) */
  percentText: string;
  /** ยอดเดือนเริ่มเรียกเก็บ แบ่งตามสัดส่วนค่าบริการแต่ละประเภทของใบเสนอนี้ (รวมได้เท่ายอดพอดี) */
  /** เลขระยะ (เริ่มที่ 1) ที่เดือนเริ่มเรียกเก็บตกอยู่ — ใช้เป็นฐานสัดส่วนของ firstDueByService */
  firstDuePhaseNo: number;
  firstDueByService: { key: string; label: string; percent: string; amount: string }[];
};
/** ระยะของเอกสารนี้ พร้อมยอดต่อเดือนแยกประเภท (ใช้ในหน้า 2 ของ PDF) */
export type SheetPhase = { start: ISODate; end: ISODate; monthlyTotal: string; /** สัดส่วนประเภทบริการของระยะนี้ เช่น "Dark Fiber 80.71% · สถานที่ 9.51%" */ percentText: string; byService: { key: string; label: string; amount: string; /** อัตราต่อหน่วยที่ไม่ซ้ำ เรียงน้อย→มาก (ว่าง = ไม่มี/ไม่ใช่รายการที่มีอัตรา เช่น ส่วนปรับยอด) */ rates: string[] }[] };
/** ค่าบริการเดิมที่มีผลตามเส้นเวลาของสัญญาเดิม (หรือค่าที่ผู้ใช้แก้เอง) — สัญญาใหม่ = ว่าง */
export type OldPhase = { start: ISODate; end: ISODate; monthly: string };
export type SheetResult =
  | { ok: true; columns: SheetColumn[]; rows: SheetRow[]; summary: SheetSummary; phases: SheetPhase[]; oldPhases: OldPhase[]; warnings: string[] }
  | { ok: false; reason: string };

/** อัตราที่ไม่ซ้ำ เรียงน้อย→มาก ทศนิยม 2 ตำแหน่ง */
const distinctRates = (rates: string[] | undefined): string[] =>
  [...new Map((rates ?? []).map((r) => [D(r).toFixed(2), D(r)])).entries()].sort((a, b) => a[1].comparedTo(b[1])).map(([t]) => t);

export const SERVICE_LABEL: Record<string, string> = {
  DARK_FIBER: "Dark Fiber",
  SUBMARINE: "Submarine",
  OPGW: "OPGW",
  WAVELENGTH: "Wavelength",
  BANDWIDTH: "Bandwidth",
  SITE: "สถานที่",
  CONDUIT: "ท่อร้อยสาย",
  ADJUST: "ส่วนปรับยอด", // = ยอดรวมของระยะ − ผลรวมรายการ
};

export const MONTH_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** ปีแสดงเป็น พ.ศ. (ค่าที่เก็บยังเป็น ค.ศ.) */
export const fmtSheetMonth = (ym: YearMonth) => `${MONTH_TH[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`;
export const fmtSheetDate = (iso: ISODate) => `${Number(iso.slice(8, 10))} ${fmtSheetMonth(yearMonthOf(iso))}`;

/** แบ่งยอดตามน้ำหนัก ปัดเป็นสตางค์ — เศษที่เหลือให้ส่วนที่มีเศษทศนิยมมากสุด เพื่อให้รวมได้เท่ายอดเป๊ะ */
function allocate(total: Money, weights: Money[]): Money[] {
  const wsum = sum(weights);
  if (wsum.isZero() || total.isZero()) return weights.map(() => D(0));
  const raw = weights.map((w) => total.times(100).times(w).dividedBy(wsum));
  const cents = raw.map((r) => r.floor());
  const rest = total.times(100).minus(sum(cents)).toNumber();
  const order = raw.map((r, i) => ({ i, frac: r.minus(cents[i]) })).sort((a, b) => b.frac.comparedTo(a.frac));
  for (let k = 0; k < rest; k++) cents[order[k % order.length].i] = cents[order[k % order.length].i].plus(1);
  return cents.map((c) => c.dividedBy(100));
}

const fail = (reason: string): SheetResult => ({ ok: false, reason });
const money = (m: Money) => m.toFixed(2);

export function prevMonth(ym: YearMonth): YearMonth {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** ระยะเวลา [start, end] นับรวมวันสิ้นสุด เป็น ปี/เดือน/วัน (ตัดส่วนที่เป็นศูนย์) */
/**
 * ระยะเวลาแบบเดียวกับตารางรายเดือน: เดือนแรกที่ไม่ได้เริ่มวันที่ 1 นับเป็นวัน (ถึงสิ้นเดือน), เดือนเต็มนับเป็นเดือน,
 * เดือนสุดท้ายที่ไม่จบสิ้นเดือนนับเป็นวัน — วันทั้งสองปลายนับรวม
 */
export function durationText(start: ISODate, end: ISODate): string {
  const ymOf = (iso: ISODate) => iso.slice(0, 7);
  const nextYm = (ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  };
  const monthEnd = (ym: string) => `${ym}-${String(daysInMonth(ym)).padStart(2, "0")}`;
  const firstOf = (ym: string) => `${ym}-01`;
  const fmt = (months: number, days: number) => {
    const parts = [
      [Math.floor(months / 12), "ปี"],
      [months % 12, "เดือน"],
      [days, "วัน"],
    ].filter(([n]) => n !== 0);
    return parts.length ? parts.map(([n, u]) => `${n} ${u}`).join(" ") : "0 วัน";
  };
  let months = 0;
  let days = 0;
  let cur = start;
  if (!start.endsWith("-01")) {
    if (end <= monthEnd(ymOf(start))) return fmt(0, diffDays(start, end) + 1);
    days += diffDays(start, monthEnd(ymOf(start))) + 1;
    cur = firstOf(nextYm(ymOf(start)));
  }
  while (monthEnd(ymOf(cur)) <= end) {
    months++;
    cur = firstOf(nextYm(ymOf(cur)));
  }
  if (cur <= end) days += diffDays(cur, end) + 1;
  return fmt(months, days);
}

/** ตัดเส้นเวลาอัตราให้อยู่ใน [from, to] (to = null → ไม่จำกัดปลาย) */
export function clipSegments(segments: RateSegment[], from: ISODate, to: ISODate | null): RateSegment[] {
  return segments
    .map((sg) => ({ ...sg, start: sg.start < from ? from : sg.start, end: to && sg.end > to ? to : sg.end }))
    .filter((sg) => sg.start <= sg.end);
}

/** เดือนเริ่มเรียกเก็บ: ผู้ใช้เลือกเอง (billingStart) ใช้ก่อน; ไม่ได้เลือก + แก้ไข/แนบท้ายที่มี paidTo = เดือนถัดจากเดือนของ paidTo */
export function resolveBillingStart(input: Pick<SheetInput, "revisionType" | "billingStart" | "paidTo">): YearMonth | null {
  if (input.billingStart) return input.billingStart;
  return input.revisionType !== "ORIGINAL" && input.paidTo ? nextMonth(yearMonthOf(input.paidTo)) : null;
}

export function buildBillingSheet(input: SheetInput): SheetResult {
  const { phases, revisionType } = input;
  const B = resolveBillingStart(input);
  if (phases.length === 0) return fail("ใบเสนอยังไม่มีระยะค่าบริการ — กรอกที่ใบเสนอก่อน");
  if (phases.some((p) => !p.start)) return fail("ใบเสนอยังไม่มีวันเริ่มมีผล — กรอกวันเริ่มที่ใบเสนอก่อน");
  const ph = phases.map((p) => ({ ...p, start: p.start as ISODate, end: p.end ?? input.fallbackEnd }));
  if (ph.some((p) => !p.end)) return fail("ใบเสนอยังไม่มีวันสิ้นสุด — กรอกวันสิ้นสุดที่ใบเสนอก่อน");
  const dated = ph as (Omit<(typeof ph)[number], "end"> & { end: ISODate })[];
  if (!B) return fail(revisionType === "ORIGINAL" ? "เลือกเดือนที่คาดว่าจะเริ่มเรียกเก็บ" : "เลือกวันสิ้นสุดของค่าบริการเดิม");

  const start = dated.reduce((m, p) => (p.start < m ? p.start : m), dated[0].start);
  const end = dated.reduce((m, p) => (p.end > m ? p.end : m), dated[0].end);
  if (B < yearMonthOf(start) || B > yearMonthOf(end)) {
    return fail("เดือนเริ่มเรียกเก็บอยู่นอกช่วงสัญญา — เลือกเดือนใหม่");
  }

  // ยอดปรับ = ยอดรวมของระยะ − ผลรวมรายการ (ค่าขั้นต่ำ/เพดาน)
  const adjustOf = (p: (typeof dated)[number]) => D(p.monthlyTotal).minus(sum(Object.values(p.byService)));
  const keys: string[] = [];
  for (const p of dated) {
    for (const [k, v] of Object.entries(p.byService)) if (!D(v).isZero() && !keys.includes(k)) keys.push(k);
  }
  keys.sort((a, b) => (SERVICE_ORDER[a as keyof typeof SERVICE_ORDER] ?? 99) - (SERVICE_ORDER[b as keyof typeof SERVICE_ORDER] ?? 99)); // เรียงตามใบเสนอ/เอกสาร
  if (dated.some((p) => !adjustOf(p).isZero())) keys.push("ADJUST");
  const monthlyOf = (p: (typeof dated)[number], key: string) => (key === "ADJUST" ? adjustOf(p) : D(p.byService[key] ?? 0));

  const isAmend = revisionType !== "ORIGINAL";
  const paidFrom = input.paidFrom ?? start;
  const paidTo = isAmend ? (input.paidTo ?? lastDayOf(prevMonth(B))) : null;
  if (paidTo && paidTo < paidFrom) return fail("วันสิ้นสุดของค่าบริการเดิมต้องไม่ก่อนวันเริ่มนับ");

  const warnings: string[] = [];
  let totalRows: ReturnType<typeof monthlySchedule>;
  const byColumn: Record<string, Map<YearMonth, Money>> = {};
  const paidByMonth = new Map<YearMonth, Money>();
  const oldPhases: OldPhase[] = [];
  try {
    const seg = (pick: (p: (typeof dated)[number]) => Money): RateSegment[] =>
      dated.map((p) => ({ start: p.start, end: p.end, monthly: pick(p) }));
    totalRows = monthlySchedule(seg((p) => D(p.monthlyTotal)));
    for (const k of keys) {
      byColumn[k] = new Map(monthlySchedule(seg((p) => monthlyOf(p, k))).map((r) => [r.month, r.amount]));
    }
    if (revisionType !== "ORIGINAL") {
      let paidSegments: RateSegment[];
      if (input.paidMonthly != null && paidTo) {
        paidSegments = [{ start: paidFrom, end: paidTo, monthly: D(input.paidMonthly) }];
        oldPhases.push({ start: paidFrom, end: paidTo, monthly: money(D(input.paidMonthly)) });
      } else {
        if (!input.baseRevisions?.length) warnings.push("ไม่พบสัญญาเดิม — ยอดชำระไว้ถือเป็น 0");
        const tl = buildTimeline(input.baseRevisions ?? []);
        warnings.push(...tl.warnings);
        paidSegments = tl.segments;
        oldPhases.push(...tl.segments.map((sg) => ({ start: sg.start, end: sg.end, monthly: money(D(sg.monthly)) })));
      }
      // นับเฉพาะช่วง [paidFrom, paidTo] — เดือนที่ตกครึ่งเดือน prorate ตามวัน
      for (const r of monthlySchedule(clipSegments(paidSegments, paidFrom, paidTo))) paidByMonth.set(r.month, r.amount);
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : "คำนวณตารางไม่ได้");
  }

  const rowsIdx = totalRows.findIndex((r) => r.month === B);
  if (rowsIdx < 0) return fail("เดือนเริ่มเรียกเก็บอยู่นอกช่วงสัญญา — เลือกเดือนใหม่");


  const amountsOf = (month: YearMonth) => keys.map((k) => byColumn[k].get(month) ?? D(0));
  const chargeOf = (month: YearMonth) => sum(amountsOf(month));
  const paidOf = (month: YearMonth) => (paidTo && month <= yearMonthOf(paidTo) ? (paidByMonth.get(month) ?? D(0)) : null);

  // X = Σ ค่าใหม่ (start..B) − Σ ชำระไว้ (paidFrom..paidTo); ติดลบ = ยกเว้นแล้วยกไปหักลบเดือนถัดไป
  const upToB = totalRows.slice(0, rowsIdx + 1);
  const x = sum(upToB.map((r) => chargeOf(r.month))).minus(sum(upToB.map((r) => paidOf(r.month) ?? 0)));
  let carry = x.isNegative() ? x.negated() : D(0);

  const rows: SheetRow[] = totalRows.map((r, i) => {
    const charge = chargeOf(r.month);
    const paid = paidOf(r.month);
    let due: Money | null = null;
    let note: SheetRow["note"] = null;
    if (i === rowsIdx) {
      due = x.isNegative() ? D(0) : x;
      if (x.isNegative()) note = "EXEMPT";
    } else if (i > rowsIdx) {
      if (carry.gt(0)) {
        due = Money_max0(charge.minus(carry));
        carry = Money_max0(carry.minus(charge));
        note = "OFFSET";
      } else due = charge;
    }
    return {
      month: r.month,
      from: r.parts[0].from,
      to: r.parts[r.parts.length - 1].to,
      days: r.parts.reduce((n, p) => n + p.days, 0),
      daysInMonth: r.parts[0].daysInMonth,
      amounts: Object.fromEntries(keys.map((k) => [k, money(byColumn[k].get(r.month) ?? D(0))])),
      charge: money(charge),
      paid: paid ? money(paid) : null,
      diff: i <= rowsIdx ? money(charge.minus(paid ?? 0)) : null,
      due: due ? money(due) : null,
      note,
    };
  });

  const total = sum(rows.map((r) => r.charge));
  const refPhase = dated.find((p) => p.start <= lastDayOf(B) && lastDayOf(B) <= p.end) ?? dated[dated.length - 1];
  const refTotal = D(refPhase.monthlyTotal);
  const percent = Object.fromEntries(
    keys.map((k) => [k, refTotal.isZero() ? "0.00" : round2(monthlyOf(refPhase, k).dividedBy(refTotal).times(100)).toFixed(2)]),
  );
  const next = rows[rowsIdx + 1]?.month ?? null;
  const arrears = sum(rows.slice(0, rowsIdx).map((r) => r.diff ?? 0));
  // ส่วนปรับยอดที่เป็น 0 ในระยะที่ใช้คิดยอด ไม่ต้องแสดงในสรุป (ยังอยู่ในตารางรายเดือน)
  const shownKeys = keys.filter((k) => k !== "ADJUST" || !monthlyOf(refPhase, k).isZero());
  const shares = allocate(D(rows[rowsIdx].due ?? 0), shownKeys.map((k) => monthlyOf(refPhase, k)));

  return {
    ok: true,
    phases: dated.map((p) => ({
      start: p.start,
      end: p.end,
      monthlyTotal: money(D(p.monthlyTotal)),
      percentText: keys
        .filter((k) => k !== "ADJUST" || !monthlyOf(p, k).isZero())
        .map((k) => `${SERVICE_LABEL[k] ?? k} ${D(p.monthlyTotal).isZero() ? "0.00" : round2(monthlyOf(p, k).dividedBy(D(p.monthlyTotal)).times(100)).toFixed(2)}%`)
        .join(" · "),
      byService: keys.map((k) => ({ key: k, label: SERVICE_LABEL[k] ?? k, amount: money(monthlyOf(p, k)), rates: distinctRates(p.rates?.[k]) })),
    })),
    oldPhases,
    columns: keys.map((key) => ({ key, label: SERVICE_LABEL[key] ?? key })),
    rows,
    summary: {
      start,
      end,
      durationText: durationText(start, end),
      monthlyTotal: money(refTotal),
      percent,
      contractTotal: money(total),
      guarantee: money(guaranteeAmount(total)),
      firstDueMonth: B,
      firstDue: rows[rowsIdx].due,
      arrears: money(arrears),
      arrearsFrom: rowsIdx > 0 ? rows[0].month : null,
      arrearsTo: rowsIdx > 0 ? rows[rowsIdx - 1].month : null,
      firstMonthCharge: rows[rowsIdx].charge,
      nextMonth: next && next === nextMonth(B) ? next : null,
      normalMonthly: money(refTotal),
      percentText: shownKeys.map((k) => `${SERVICE_LABEL[k] ?? k} ${percent[k]}%`).join(" · "),
      normalByService: shownKeys.map((k) => ({ key: k, label: SERVICE_LABEL[k] ?? k, amount: money(monthlyOf(refPhase, k)) })),
      firstDuePhaseNo: dated.indexOf(refPhase) + 1,
      firstDueByService: shownKeys.map((k, i) => ({ key: k, label: SERVICE_LABEL[k] ?? k, percent: percent[k], amount: money(shares[i]) })),
    },
    warnings,
  };
}

const Money_max0 = (m: Money) => (m.isNegative() ? D(0) : m);
