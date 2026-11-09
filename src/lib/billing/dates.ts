/**
 * วันที่ทางธุรกิจเป็นสตริง "YYYY-MM-DD" (ค.ศ.) และเดือนเป็น "YYYY-MM"
 * คำนวณด้วย UTC ล้วน เพื่อไม่ให้ timezone ทำให้วันเลื่อน
 */
export type ISODate = string;
export type YearMonth = string;

const DAY_MS = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISODate(s: ISODate): Date {
  const m = ISO_RE.exec(s);
  if (!m) throw new Error(`รูปแบบวันที่ไม่ถูกต้อง: ${s}`);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1) throw new Error(`วันที่ไม่มีจริง: ${s}`);
  return d;
}

export function toISODate(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

/** แปลง Date จาก Prisma (@db.Date → เที่ยงคืน UTC) เป็น ISODate */
export function fromDbDate(d: Date): ISODate {
  return toISODate(d);
}

export function addDays(s: ISODate, days: number): ISODate {
  return toISODate(new Date(parseISODate(s).getTime() + days * DAY_MS));
}

/** จำนวนวันจาก a ถึง b (b − a) */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / DAY_MS);
}

export function daysInMonth(ym: YearMonth): number {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function yearMonthOf(s: ISODate): YearMonth {
  return s.slice(0, 7);
}

export function firstDayOf(ym: YearMonth): ISODate {
  return `${ym}-01`;
}

export function lastDayOf(ym: YearMonth): ISODate {
  return `${ym}-${String(daysInMonth(ym)).padStart(2, "0")}`;
}

export function nextMonth(ym: YearMonth): YearMonth {
  const [y, m] = ym.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** รายการเดือนตั้งแต่ from ถึง through (รวมทั้งสองเดือน) */
export function monthsBetween(from: YearMonth, through: YearMonth): YearMonth[] {
  const out: YearMonth[] = [];
  for (let ym = from; ym <= through; ym = nextMonth(ym)) out.push(ym);
  return out;
}

export const minDate = (a: ISODate, b: ISODate) => (a <= b ? a : b);
export const maxDate = (a: ISODate, b: ISODate) => (a >= b ? a : b);
