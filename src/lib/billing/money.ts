import Decimal from "decimal.js";

/** Decimal แยก instance สำหรับงานเงิน — ห้ามใช้ float คำนวณเงิน (CLAUDE.md) */
export const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Money = InstanceType<typeof Money>;

/** รับ number / string / Decimal (รวม Prisma.Decimal ที่เป็นคนละ copy ของ decimal.js) */
export type MoneyInput = number | string | { toString(): string };

export function D(v: MoneyInput): Money {
  if (v instanceof Money) return v;
  return new Money(typeof v === "number" ? v : v.toString());
}

/** ปัดทศนิยม 2 ตำแหน่งแบบปัดครึ่งขึ้น (สตางค์) */
export function round2(v: MoneyInput): Money {
  return D(v).toDecimalPlaces(2, Money.ROUND_HALF_UP);
}

export function sum(values: MoneyInput[]): Money {
  return values.reduce<Money>((acc, v) => acc.plus(D(v)), new Money(0));
}

/** แสดงผลเป็น "1,234.50" */
export function formatBaht(v: MoneyInput): string {
  const [int, frac] = round2(v).toFixed(2).split(".");
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${frac}`;
}
