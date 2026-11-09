/**
 * กฎคำนวณค่าบริการ — docs/REQUIREMENTS.md §4–§5
 * ทุกฟังก์ชันเป็น pure function รับ/คืน Decimal (บาท ไม่รวม VAT)
 */
import ratesFile from "../../../data/rates.json";
import { addDays, diffDays, type ISODate } from "./dates";
import { D, Money, round2, sum, type MoneyInput } from "./money";

export type ServiceType =
  | "DARK_FIBER"
  | "SUBMARINE"
  | "OPGW"
  | "WAVELENGTH"
  | "BANDWIDTH"
  | "SITE"
  | "CONDUIT";

export type AdssMinRule = { thresholdLt: number; add: number; cap: number };

/** ค่าตั้งต้นจาก data/rates.json — ตอนใช้งานจริงให้ส่งอัตราจาก RateTable ที่มีผล ณ วันนั้นเข้ามา */
export const DEFAULT_RATES: Record<ServiceType, number> = Object.fromEntries(
  ratesFile.rates.map((r) => [r.service_type, r.rate]),
) as Record<ServiceType, number>;

const dfRule = ratesFile.rates.find((r) => r.service_type === "DARK_FIBER")!.min_rule!;
export const DEFAULT_ADSS_RULE: AdssMinRule = {
  thresholdLt: dfRule.threshold_lt,
  add: dfRule.add,
  cap: dfRule.cap,
};

export const DEFAULT_TERMS = {
  paymentDays: ratesFile.terms.payment_days_default, // 45 (บางเอกสาร 30 — ตั้งต่อสัญญาได้)
  lateInterestPa: ratesFile.terms.late_interest_pa, // 0.15
  guaranteeRatio: ratesFile.terms.guarantee_ratio, // 0.10
  interestDayBasis: 365,
} as const;

// ───────── ค่าบริการต่อรายการ ─────────

export type LineInput = {
  serviceType: ServiceType;
  /** core / ความยาวคลื่น / Mbps / ตู้ / ท่อย่อย ตามประเภทบริการ */
  quantity: MoneyInput;
  distanceKm?: MoneyInput | null;
  /** จำนวนวงจร (Bandwidth) — default 1 */
  circuitCount?: number | null;
  rate?: MoneyInput | null;
  /** สัดส่วนกรณีเส้นทาง/ท่อย่อยใช้ร่วม — default 1 */
  shareRatio?: MoneyInput | null;
};

const needsKm: ServiceType[] = ["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH", "CONDUIT"];

/**
 * ค่าบริการรายเดือนของ 1 รายการ (ก่อนกฎขั้นต่ำ ADSS) ปัด 2 ตำแหน่ง
 * - Dark Fiber / OPGW / Submarine: core × km × อัตรา
 * - Wavelength: ความยาวคลื่น × km × อัตรา
 * - Bandwidth: (Mbps ÷ 2) × อัตรา × จำนวนวงจร — Mbps ต้องเป็นทวีคูณของ 2
 * - สถานที่: ตู้ × อัตรา
 * - ท่อร้อยสาย: km × อัตรา × ท่อย่อย
 */
export function lineMonthlyCharge(line: LineInput): Money {
  const rate = D(line.rate ?? DEFAULT_RATES[line.serviceType]);
  const qty = D(line.quantity);
  const share = D(line.shareRatio ?? 1);
  if (qty.isNegative()) throw new Error("จำนวนต้องไม่ติดลบ");

  let km = D(0);
  if (needsKm.includes(line.serviceType)) {
    if (line.distanceKm == null) throw new Error(`${line.serviceType} ต้องมีระยะทาง (km)`);
    km = D(line.distanceKm);
  }

  let amount: Money;
  switch (line.serviceType) {
    case "DARK_FIBER":
    case "OPGW":
    case "SUBMARINE":
    case "WAVELENGTH":
      amount = qty.times(km).times(rate);
      break;
    case "CONDUIT":
      amount = km.times(rate).times(qty);
      break;
    case "BANDWIDTH": {
      const units = qty.dividedBy(2);
      if (!units.isInteger()) throw new Error(`Bandwidth ต้องเป็นทวีคูณของ 2 Mbps (ได้ ${qty.toString()})`);
      amount = units.times(rate).times(line.circuitCount ?? 1);
      break;
    }
    case "SITE":
      amount = qty.times(rate);
      break;
  }
  return round2(amount.times(share));
}

// ───────── กฎขั้นต่ำ/เพดาน Dark Fiber ADSS / Fig-8 ─────────

/** Σ(core × km) ของรายการ Dark Fiber (ADSS/Fig-8) ทั้งสัญญา */
export function sumCoreKm(lines: { quantity: MoneyInput; distanceKm: MoneyInput }[]): Money {
  return sum(lines.map((l) => D(l.quantity).times(D(l.distanceKm))));
}

/**
 * ค่าบริการ Dark Fiber ADSS/Fig-8 รวมทั้งสัญญาหลังใช้กฎขั้นต่ำ
 *   base = อัตรา × Σ(core × km)
 *   Σ < 30 → MIN(base + 11,750, 33,000)   ไม่เช่นนั้น → base
 * ตัวอย่าง 2 core × 10 km: 22,000 + 11,750 = 33,750 → ตัดเพดาน 33,000
 */
export function darkFiberAdssCharge(
  totalCoreKm: MoneyInput,
  rate: MoneyInput = DEFAULT_RATES.DARK_FIBER,
  rule: AdssMinRule = DEFAULT_ADSS_RULE,
): Money {
  const ck = D(totalCoreKm);
  if (ck.lte(0)) return new Money(0);
  const base = ck.times(D(rate));
  if (ck.lt(rule.thresholdLt)) return round2(Money.min(base.plus(rule.add), rule.cap));
  return round2(base);
}

export type PhaseLine = LineInput & { id?: string };

export type PhaseChargeResult = {
  lines: { id?: string; amount: Money }[];
  /** ส่วนเพิ่มจากกฎขั้นต่ำ ADSS (0 ถ้าไม่เข้าเงื่อนไข) */
  adssAdjustment: Money;
  total: Money;
};

/**
 * ค่าบริการรายเดือนของ 1 ระยะ: รวมรายการ + ส่วนเพิ่มขั้นต่ำ ADSS (คิดจาก Σ core×km ของ Dark Fiber ทั้งระยะ)
 * Dark Fiber ในระบบ = ADSS/Fig-8 (OPGW, Submarine เป็น serviceType แยก ไม่เข้ากฎนี้)
 */
export function phaseMonthlyCharge(
  lines: PhaseLine[],
  opts: { adssRule?: AdssMinRule } = {},
): PhaseChargeResult {
  const priced = lines.map((l) => ({ id: l.id, amount: lineMonthlyCharge(l) }));

  const df = lines.filter((l) => l.serviceType === "DARK_FIBER");
  let adssAdjustment = new Money(0);
  if (df.length > 0) {
    const ck = sumCoreKm(df.map((l) => ({ quantity: l.quantity, distanceKm: l.distanceKm ?? 0 })));
    const rate = df[0].rate ?? DEFAULT_RATES.DARK_FIBER;
    const dfLinesTotal = sum(priced.filter((_, i) => lines[i].serviceType === "DARK_FIBER").map((p) => p.amount));
    const dfCharge = darkFiberAdssCharge(ck, rate, opts.adssRule);
    adssAdjustment = Money.max(dfCharge.minus(dfLinesTotal), 0);
  }

  return {
    lines: priced,
    adssAdjustment,
    total: sum(priced.map((p) => p.amount)).plus(adssAdjustment),
  };
}

// ───────── Prorate รายวัน ─────────

/** เดือนไม่เต็ม: monthly × วันที่ใช้งาน ÷ วันในเดือน ปัด 2 ตำแหน่ง */
export function prorate(monthly: MoneyInput, daysUsed: number, daysInMonth: number): Money {
  if (daysUsed < 0 || daysUsed > daysInMonth) throw new Error(`วันใช้งาน ${daysUsed} ไม่อยู่ในช่วง 0..${daysInMonth}`);
  if (daysUsed === daysInMonth) return D(monthly);
  return round2(D(monthly).times(daysUsed).dividedBy(daysInMonth));
}

// ───────── การชำระ / ดอกเบี้ย / หลักประกัน ─────────

/** วันครบกำหนดชำระ = วันรับใบแจ้งหนี้ + paymentDays (default 45) */
export function paymentDueDate(invoiceReceived: ISODate, paymentDays: number = DEFAULT_TERMS.paymentDays): ISODate {
  return addDays(invoiceReceived, paymentDays);
}

/**
 * ดอกเบี้ยค้างชำระ คิดรายวันจากยอดค้าง: ยอด × อัตราต่อปี × วันเกิน ÷ 365
 * วันเกิน = paidDate − dueDate (ชำระภายในวันครบกำหนด = 0)
 */
export function lateInterest(
  principal: MoneyInput,
  dueDate: ISODate,
  paidDate: ISODate,
  opts: { ratePa?: MoneyInput; dayBasis?: number } = {},
): { daysLate: number; interest: Money } {
  const daysLate = Math.max(0, diffDays(dueDate, paidDate));
  const ratePa = D(opts.ratePa ?? DEFAULT_TERMS.lateInterestPa);
  const basis = opts.dayBasis ?? DEFAULT_TERMS.interestDayBasis;
  return { daysLate, interest: round2(D(principal).times(ratePa).times(daysLate).dividedBy(basis)) };
}

/**
 * หลักประกัน = 10% ของมูลค่าทั้งสัญญา ปัดขึ้นเป็นบาทเต็ม
 * (ยืนยันจากเอกสาร 3 ฉบับ: 367,457.22 → 367,458 / 951,998.92 → 951,999 / 6,644,631.93 → 6,644,632)
 */
export function guaranteeAmount(totalContractValue: MoneyInput, ratio: MoneyInput = DEFAULT_TERMS.guaranteeRatio): Money {
  return D(totalContractValue).times(D(ratio)).toDecimalPlaces(0, Money.ROUND_CEIL);
}

// ───────── เส้นทางร่วม ─────────

/** สัดส่วนหารเท่ากัน 2 ราย = 0.5, 3 ราย = 0.333333 (เก็บใน RouteCostShare.shareRatio) */
export function equalShareRatio(users: number): Money {
  if (!Number.isInteger(users) || users < 1) throw new Error("จำนวนผู้ใช้ต้องเป็นจำนวนเต็ม ≥ 1");
  return new Money(1).dividedBy(users).toDecimalPlaces(6, Money.ROUND_HALF_UP);
}

/**
 * หารยอดเท่ากันตามจำนวนผู้ใช้ โดยผลรวมต้องเท่ายอดเดิมพอดี
 * เศษสตางค์ให้รายแรกๆ ตามลำดับ (เช่น 100.00 ÷ 3 = 33.34, 33.33, 33.33)
 */
export function splitEqually(total: MoneyInput, users: number): Money[] {
  if (!Number.isInteger(users) || users < 1) throw new Error("จำนวนผู้ใช้ต้องเป็นจำนวนเต็ม ≥ 1");
  const satang = D(total).times(100);
  if (!satang.isInteger()) throw new Error("ยอดต้องมีทศนิยมไม่เกิน 2 ตำแหน่ง");
  const base = satang.dividedToIntegerBy(users);
  const remainder = satang.minus(base.times(users)).toNumber();
  return Array.from({ length: users }, (_, i) => base.plus(i < remainder ? 1 : 0).dividedBy(100));
}
