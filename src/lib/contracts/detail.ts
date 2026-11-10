/** รายละเอียดสัญญา — pure functions (ทดสอบได้โดยไม่ต้องมีฐานข้อมูล) */
import { buildTimeline, D, DEFAULT_TERMS, Money, monthlySchedule, sum, type RevisionInput, type ScheduleRow } from "@/lib/billing";

export type ScheduleYear = { year: number; rows: ScheduleRow[]; total: Money };

export type ContractSchedule = {
  years: ScheduleYear[];
  /** มูลค่าทั้งสัญญาตามตาราง (ผลรวมทุกเดือนตลอดอายุ) */
  total: Money;
  months: number;
  warnings: string[];
};

/**
 * ตารางค่าบริการรายเดือนจากทุก revision (revision ใหม่มีผลแทนของเดิมตั้งแต่ระยะแรก)
 * จัดกลุ่มตามปี ค.ศ. (แสดงผลเป็น พ.ศ.) — ข้อมูลผิดรูป (ช่วงซ้อนกัน) คืนเป็น warning แทนการ throw
 */
export function contractSchedule(revisions: RevisionInput[]): ContractSchedule {
  let rows: ScheduleRow[] = [];
  let warnings: string[] = [];
  try {
    const t = buildTimeline(revisions);
    warnings = t.warnings;
    rows = monthlySchedule(t.segments);
  } catch (e) {
    warnings = [e instanceof Error ? e.message : String(e)];
  }
  const byYear = new Map<number, ScheduleRow[]>();
  for (const r of rows) {
    const y = Number(r.month.slice(0, 4));
    byYear.set(y, [...(byYear.get(y) ?? []), r]);
  }
  const years = [...byYear].map(([year, rs]) => ({ year, rows: rs, total: sum(rs.map((r) => r.amount)) }));
  return { years, total: sum(rows.map((r) => r.amount)), months: rows.length, warnings };
}

/** หลักประกันอ้างอิง = 10% ของมูลค่าทั้งสัญญา ปัดขึ้นเป็นบาทเต็ม (ตรงกับ e-LG ในเอกสารจริง เช่น 3,674,572.20 → 367,458.00) */
export function guaranteeReference(totalValue: { toString(): string }): Money {
  return D(totalValue).times(DEFAULT_TERMS.guaranteeRatio).toDecimalPlaces(0, Money.ROUND_CEIL);
}

/** "3 ปี 3 เดือน" จากจำนวนเดือน */
export function monthsLabel(n: number): string {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return [y && `${y} ปี`, m && `${m} เดือน`].filter(Boolean).join(" ") || "0 เดือน";
}
