/**
 * ตารางค่าบริการรายเดือนของสัญญาที่มีหลาย revision / หลายระยะ
 * - แต่ละระยะ (RevisionPhase) = ช่วงอัตรา (RateSegment) ที่มียอดรายเดือนคงที่
 * - revision ใหม่มีผลแทนของเดิมตั้งแต่วันเริ่มของระยะแรก
 * - เดือนไม่เต็ม prorate รายวันต่อช่วง แล้วรวมในเดือนนั้น
 */
import {
  daysInMonth,
  diffDays,
  firstDayOf,
  lastDayOf,
  maxDate,
  minDate,
  monthsBetween,
  yearMonthOf,
  addDays,
  type ISODate,
  type YearMonth,
} from "./dates";
import { D, Money, sum, type MoneyInput } from "./money";
import { prorate } from "./rules";

export type RateSegment = {
  start: ISODate;
  end: ISODate;
  monthly: MoneyInput;
  revisionNo?: number;
  phaseNo?: number;
};

export type ScheduleRow = {
  month: YearMonth;
  amount: Money;
  /** true ถ้าเดือนนี้มีช่วงที่ไม่เต็มเดือน (ธงเดือนไม่เต็มในสรุปการเรียกเก็บ) */
  partial: boolean;
  parts: {
    revisionNo?: number;
    phaseNo?: number;
    from: ISODate;
    to: ISODate;
    days: number;
    daysInMonth: number;
    monthly: Money;
    amount: Money;
  }[];
};

export type RevisionInput = {
  revisionNo: number;
  phases: { phaseNo: number; effectiveStart: ISODate | null; effectiveEnd: ISODate | null; monthlyTotal: MoneyInput }[];
};

/**
 * รวมทุก revision เป็นเส้นเวลาอัตราเดียว: revision เลขมากกว่าตัดช่วงของ revision ก่อนหน้า
 * ตั้งแต่วันเริ่มของระยะแรกเป็นต้นไป ระยะที่ไม่มีวันที่จะถูกข้ามและแจ้งใน warnings
 */
export function buildTimeline(revisions: RevisionInput[]): { segments: RateSegment[]; warnings: string[] } {
  const warnings: string[] = [];
  let segments: RateSegment[] = [];

  for (const rev of [...revisions].sort((a, b) => a.revisionNo - b.revisionNo)) {
    const dated: RateSegment[] = [];
    for (const p of [...rev.phases].sort((a, b) => a.phaseNo - b.phaseNo)) {
      if (!p.effectiveStart || !p.effectiveEnd) {
        warnings.push(`ครั้งที่ ${rev.revisionNo} ระยะ ${p.phaseNo}: ไม่มีวันเริ่ม/สิ้นสุด — ไม่นำมาคำนวณ`);
        continue;
      }
      dated.push({
        start: p.effectiveStart,
        end: p.effectiveEnd,
        monthly: p.monthlyTotal,
        revisionNo: rev.revisionNo,
        phaseNo: p.phaseNo,
      });
    }
    if (dated.length === 0) continue;

    const cutoff = dated[0].start;
    segments = segments
      .map((s) => ({ ...s, end: minDate(s.end, addDays(cutoff, -1)) }))
      .filter((s) => s.start <= s.end);
    segments.push(...dated);
  }

  assertNoOverlap(segments);
  return { segments, warnings };
}

function assertNoOverlap(segments: RateSegment[]) {
  const sorted = [...segments].sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].start > sorted[i].end) throw new Error(`ช่วง ${sorted[i].start}–${sorted[i].end} วันเริ่มอยู่หลังวันสิ้นสุด`);
    if (i > 0 && sorted[i].start <= sorted[i - 1].end) {
      throw new Error(`ช่วงอัตราซ้อนกัน: ${sorted[i - 1].start}–${sorted[i - 1].end} กับ ${sorted[i].start}–${sorted[i].end}`);
    }
  }
}

/** ตารางรายเดือน; จำกัดช่วงด้วย from/through (YYYY-MM) ได้ */
export function monthlySchedule(
  segments: RateSegment[],
  range: { from?: YearMonth; through?: YearMonth } = {},
): ScheduleRow[] {
  if (segments.length === 0) return [];
  assertNoOverlap(segments);

  const first = segments.reduce((m, s) => minDate(m, s.start), segments[0].start);
  const last = segments.reduce((m, s) => maxDate(m, s.end), segments[0].end);
  const from = range.from ?? yearMonthOf(first);
  const through = range.through ?? yearMonthOf(last);

  const rows: ScheduleRow[] = [];
  for (const ym of monthsBetween(from, through)) {
    const mStart = firstDayOf(ym);
    const mEnd = lastDayOf(ym);
    const dim = daysInMonth(ym);
    const parts: ScheduleRow["parts"] = [];

    for (const s of segments) {
      const a = maxDate(s.start, mStart);
      const b = minDate(s.end, mEnd);
      if (a > b) continue;
      const days = diffDays(a, b) + 1;
      parts.push({
        revisionNo: s.revisionNo,
        phaseNo: s.phaseNo,
        from: a,
        to: b,
        days,
        daysInMonth: dim,
        monthly: D(s.monthly),
        amount: prorate(s.monthly, days, dim),
      });
    }
    if (parts.length === 0) continue;
    parts.sort((x, y) => x.from.localeCompare(y.from));
    rows.push({
      month: ym,
      amount: sum(parts.map((p) => p.amount)),
      partial: parts.some((p) => p.days < dim) && sum(parts.map((p) => p.days)).lt(dim),
      parts,
    });
  }
  return rows;
}

/** มูลค่าทั้งสัญญา = ผลรวมตารางรายเดือนตลอดอายุ */
export function totalContractValue(segments: RateSegment[]): Money {
  return sum(monthlySchedule(segments).map((r) => r.amount));
}

/**
 * ยอดเรียกเก็บย้อนหลัง/ปรับปรุงสำหรับช่วงเดือน = ยอดที่ควรเก็บตามตาราง − ยอดที่เรียกเก็บไปแล้วของเดือนนั้น
 * ใช้กับบิลแรก (ย้อนหลังรวมเดือนที่ค้าง) และกรณี revision มีผลย้อนหลัง
 */
export function catchUpBill(
  segments: RateSegment[],
  from: YearMonth,
  through: YearMonth,
  alreadyBilled: Partial<Record<YearMonth, MoneyInput>> = {},
): { lines: { month: YearMonth; due: Money; billed: Money; diff: Money }[]; total: Money } {
  const sched = new Map(monthlySchedule(segments, { from, through }).map((r) => [r.month, r.amount]));
  const lines = monthsBetween(from, through).map((month) => {
    const due = sched.get(month) ?? new Money(0);
    const billed = D(alreadyBilled[month] ?? 0);
    return { month, due, billed, diff: due.minus(billed) };
  });
  return { lines, total: sum(lines.map((l) => l.diff)) };
}
