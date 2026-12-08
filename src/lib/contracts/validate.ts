/**
 * ฟอร์มสัญญา / การแก้ไขสัญญา — ตรวจข้อมูลและคำนวณยอด (pure ใช้ได้ทั้ง client และ server)
 * ฟอร์มเก็บค่าเป็นข้อความ (Draft) → parse เป็นข้อมูลที่บันทึกได้ (Parsed) พร้อม error ราย path เช่น "phases.0.lines.1.distanceKm"
 * ยอดเงินใช้ Decimal เสมอ; ค่าบริการรายการคำนวณจาก lineMonthlyCharge ถ้าผู้ใช้ไม่ได้กำหนดยอดเอง
 */
import type { CableType, DocumentKind, GuaranteeType, QuantityUnit, RevisionType, ServiceType } from "@/generated/prisma/enums";
import type { PendingUpload } from "@/lib/documents/save";
import { buildTimeline, D, DEFAULT_RATES, guaranteeAmount, lineMonthlyCharge, Money, phaseMonthlyCharge, round2, sum, totalContractValue, type RevisionInput } from "@/lib/billing";

export type FieldErrors = Record<string, string>;

// ───────── Draft (ค่าในฟอร์ม เป็นข้อความทั้งหมด) ─────────

export type LineDraft = {
  serviceType: ServiceType | "";
  cableType: CableType | "";
  origin: string;
  destination: string;
  quantity: string;
  circuitCount: string;
  coreNumbers: string;
  distanceKm: string;
  rate: string;
  /** ว่าง = ใช้ยอดที่คำนวณ */
  monthlyAmount: string;
  /** id บริษัทที่ใช้ร่วมของแถวนี้ (ไม่รวมบริษัท) — มีอย่างน้อย 1 = ใช้ร่วม; ค่าบริการ = ยอดเต็ม ÷ (1 + จำนวนบริษัท) */
  sharedWith: string[];
  /** เก็บไว้แสดงข้อมูลเก่าเท่านั้น — ไม่ใช้คำนวณแล้ว */
  shareRatio: string;
  fiberSegmentId: string;
  /** จุดท่อของรายการ CONDUIT (ว่าง = จับคู่/สร้างตามชื่อตอนบันทึก) */
  conduitRouteId: string;
  /** เส้นทางของรายการ BANDWIDTH (ว่าง = จับคู่/สร้างตามชื่อตอนบันทึก) */
  bandwidthRouteId: string;
  note: string;
};

export type PhaseDraft = { effectiveStart: string; effectiveEnd: string; lines: LineDraft[] };

/** รายการหลักประกัน 1 รายการ (1 ฉบับมีได้หลายรายการ — ยอดรวมเป็นหลักประกันของฉบับ) */
/** ไฟล์ที่แนบกับหลักประกันรายการนี้แล้ว (ฉบับเดิม — แสดงอย่างเดียว) */
export type GuaranteeFileRef = { id: string; fileName: string; key: string };

/** id = แถวเดิม (ฉบับที่แก้ไข) — ใช้ผูกไฟล์เดิมกับแถวใหม่; files = ไฟล์ที่อัปโหลดใหม่ในฟอร์มนี้ */
export type GuaranteeDraft = {
  id?: string;
  type: GuaranteeType | "";
  amount: string;
  validFrom: string;
  validTo: string;
  /** ไม่มีวันหมดอายุ — ไม่ต้องกรอกวันสิ้นสุด */
  noExpiry?: boolean;
  note: string;
  existing?: GuaranteeFileRef[];
  files?: AttachmentDraft[];
};
export const emptyGuarantee = (): GuaranteeDraft => ({ type: "", amount: "", validFrom: "", validTo: "", noExpiry: false, note: "" });

export type RevisionDraft = {
  revisionType: RevisionType;
  /** วัน/เดือน/ปี พ.ศ. */
  signedDate: string;
  documentRefs: string;
  note: string;
  /** ว่าง = 10% ของมูลค่าทั้งสัญญา ปัดขึ้นเป็นบาท */
  guaranteeAmount: string;
  /** มีรายการ → guaranteeAmount = ยอดรวมของรายการ (ช่องข้างบนใช้เฉพาะสัญญาเก่าที่ยังไม่มีรายการ) */
  guarantees?: GuaranteeDraft[];
  phases: PhaseDraft[];
};

export type ContractHeaderDraft = {
  contractNo: string;
  customerId: string;
  guaranteeType: GuaranteeType | "";
  regionId: string;
  autoRenewYears: string;
  paymentDays: string;
  note: string;
};

/** ไฟล์สัญญาที่อัปโหลดไว้ระหว่างกรอกฟอร์ม — สร้างเป็น Document ผูกกับฉบับตอนบันทึก (annexNo เป็นข้อความ เหมือนช่องอื่นของฟอร์ม) */
export type AttachmentDraft = PendingUpload & { kind: DocumentKind; annexNo: string; title: string };

export const emptyLine = (serviceType: ServiceType | "" = ""): LineDraft => ({
  serviceType,
  cableType: "",
  origin: "",
  destination: "",
  quantity: "",
  circuitCount: "",
  coreNumbers: "",
  distanceKm: "",
  rate: serviceType ? String(DEFAULT_RATES[serviceType]) : "",
  monthlyAmount: "",
  sharedWith: [],
  shareRatio: "",
  fiberSegmentId: "",
  conduitRouteId: "",
  bandwidthRouteId: "",
  note: "",
});

export const emptyPhase = (): PhaseDraft => ({ effectiveStart: "", effectiveEnd: "", lines: [emptyLine()] });

// ───────── ค่าพื้นฐาน ─────────

export const UNIT_OF: Record<ServiceType, QuantityUnit> = {
  DARK_FIBER: "CORE",
  SUBMARINE: "CORE",
  OPGW: "CORE",
  WAVELENGTH: "WAVELENGTH",
  BANDWIDTH: "MBPS",
  SITE: "CABINET",
  CONDUIT: "SUBDUCT",
};

export const NEEDS_KM: ServiceType[] = ["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH", "CONDUIT"];
export const FIBER_TYPES: ServiceType[] = ["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH"];
/** ประเภทที่ต้องระบุปลายทาง (Bandwidth ไม่บังคับ, สถานที่ไม่มี) */
export const ROUTE_TYPES: ServiceType[] = ["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH", "CONDUIT"];

/** จัดกลุ่มตามประเภทบริการ ตามลำดับที่ประเภทนั้นปรากฏก่อน (stable); ยังไม่เลือกประเภทอยู่ท้าย */
export function orderLinesBySection(lines: LineDraft[]): LineDraft[] {
  const order: (ServiceType | "")[] = [];
  for (const l of lines) if (l.serviceType && !order.includes(l.serviceType)) order.push(l.serviceType);
  const rank = (t: ServiceType | "") => (t ? order.indexOf(t) : order.length);
  return [...lines].sort((a, b) => rank(a.serviceType) - rank(b.serviceType));
}

/**
 * เลขที่สัญญา เช่น "บ.2/2569": เมื่อพิมพ์ปี พ.ศ. 25xx/26xx ต่อท้ายเลขที่ (ไม่มี "/") ระบบแทรก "/" ให้เอง
 * shortcut: ดูจากปีที่ขึ้นต้นด้วย 25/26 เท่านั้น เลขที่ที่ท้ายด้วย 25xx/26xx โดยไม่ตั้งใจจะถูกแทรก "/" ด้วย
 */
export function formatContractNoInput(raw: string): string {
  if (raw.includes("/")) return raw;
  const m = raw.match(/^(.*?)(\d+)$/);
  if (!m || m[2].length < 5) return raw;
  const year = m[2].slice(-4);
  if (!/^2[56]\d\d$/.test(year)) return raw;
  return `${m[1]}${m[2].slice(0, -4)}/${year}`;
}

/**
 * พิมพ์วันที่ขณะกรอก: พิมพ์แค่ตัวเลขก็ได้ ระบบแทรก "/" ให้เอง (วว/ดด/ปปปป) — ถ้าพิมพ์ "/" เองก็ยึดตามที่พิมพ์
 * shortcut: ไม่ตรวจค่าวันที่ระหว่างพิมพ์ (ตรวจตอนบันทึกด้วย parseDmyBE)
 */
export function formatDmyInput(raw: string): string {
  const caps = [2, 2, 4];
  const parts = [""];
  for (const c of raw) {
    if (c === "/") {
      if (parts[parts.length - 1] !== "" && parts.length < 3) parts.push("");
      continue;
    }
    if (!/\d/.test(c)) continue;
    let i = parts.length - 1;
    if (parts[i].length >= caps[i]) {
      if (parts.length >= 3) continue;
      parts.push("");
      i++;
    }
    parts[i] += c;
  }
  return parts.join("/");
}

/** "1/10/2568" หรือ "01/10/2568" (พ.ศ.) → "2025-10-01"; ไม่ถูกต้อง → null */
export function parseDmyBE(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [d, mo, be] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const y = be - 543;
  if (be < 2400 || mo < 1 || mo > 12 || d < 1) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "2025-10-01" → "01/10/2568" */
export function toDmyBE(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${Number(y) + 543}`;
}

/** ตัวเลขจากฟอร์ม (ตัด , และช่องว่าง) → Decimal; ว่าง → null; ผิดรูป → undefined */
export function parseNum(s: string): Money | null | undefined {
  const t = s.replace(/[,\s]/g, "");
  if (!t) return null;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return D(t);
}

/** "4, 11" / "12,14 16" → [4, 11]; ผิดรูป → null */
export function parseCoreNumbers(s: string): number[] | null {
  const t = s.trim();
  if (!t) return [];
  const parts = t.split(/[\s,]+/).filter(Boolean);
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  return [...new Set(parts.map(Number))].sort((a, b) => a - b);
}

// ───────── คำนวณยอด (ใช้แสดงผลสดในฟอร์มด้วย) ─────────

/** ค่าบริการตามสูตรของ 1 รายการ — ข้อมูลไม่พอ → null */
/** จำนวนผู้หารของแถว = 1 + จำนวนบริษัทที่ใช้ร่วมของแถว */
const rowN = (l: LineDraft) => 1 + l.sharedWith.length;

export function computeLine(l: LineDraft): Money | null {
  if (!l.serviceType) return null;
  const qty = parseNum(l.quantity);
  const rate = parseNum(l.rate);
  const km = parseNum(l.distanceKm);
  const circuits = parseNum(l.circuitCount);
  if (!qty || rate === undefined || km === undefined || circuits === undefined) return null;
  if (NEEDS_KM.includes(l.serviceType) && !km) return null;
  try {
    const full = lineMonthlyCharge({
      serviceType: l.serviceType,
      quantity: qty,
      distanceKm: km,
      rate: rate ?? undefined,
      circuitCount: circuits ? circuits.toNumber() : null,
    });
    const n = rowN(l);
    return n > 1 ? round2(full.dividedBy(n)) : full;
  } catch {
    return null;
  }
}

/** ยอดที่จะบันทึกของรายการ: ยอดที่กรอกเอง หรือยอดตามสูตร */
export function lineAmount(l: LineDraft): Money | null {
  const own = parseNum(l.monthlyAmount);
  if (own) return own;
  return computeLine(l);
}

/**
 * ยอดรายเดือนของระยะ = ผลรวมรายการ + ส่วนเพิ่มขั้นต่ำ ADSS (คิดจาก Σ core×km ของ Dark Fiber ตามสูตร)
 * รายการที่ยังคำนวณไม่ได้นับเป็น 0
 */
export function computePhase(lines: LineDraft[]): { total: Money; adssAdjustment: Money } {
  const amounts = lines.map((l) => lineAmount(l) ?? new Money(0));
  const df = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => l.serviceType === "DARK_FIBER" && parseNum(l.quantity) && parseNum(l.distanceKm));
  let adssAdjustment = new Money(0);
  if (df.length) {
    const r = phaseMonthlyCharge(
      df.map(({ l }) => ({
        serviceType: "DARK_FIBER" as const,
        quantity: parseNum(l.quantity)!,
        distanceKm: parseNum(l.distanceKm)!,
        rate: parseNum(l.rate) ?? undefined,
      })),
    );
    // ส่วนเพิ่มคิดบนยอดเต็ม (ก่อนหาร) เทียบกับยอดเต็มของรายการ DF (ยอดกำหนดเองถือเป็นยอดสุดท้าย)
    // ทุกแถวอยู่ใน "ราคาเต็ม": ยอดกำหนดเองของแถวใช้ร่วมคือยอดหลังหารแล้ว → คูณ n ของแถวนั้นกลับ
    const dfFull = sum(
      df.map(({ l }) => {
        const own = parseNum(l.monthlyAmount);
        if (own) return own.times(rowN(l));
        return computeLine({ ...l, sharedWith: [] }) ?? new Money(0);
      }),
    );
    adssAdjustment = Money.max(r.total.minus(dfFull), 0);
    // ทุกแถว Dark Fiber ใช้ร่วมและ n เท่ากัน → ส่วนเพิ่มหารด้วย n นั้น; n ต่างกัน → ไม่หาร
    const n0 = rowN(df[0].l);
    if (n0 > 1 && df.every(({ l }) => rowN(l) === n0)) adssAdjustment = round2(adssAdjustment.dividedBy(n0));
  }
  return { total: sum(amounts).plus(adssAdjustment), adssAdjustment };
}

// ───────── Parsed (บันทึกได้) ─────────

export type ParsedLine = {
  lineNo: number;
  serviceType: ServiceType;
  cableType: CableType | null;
  origin: string;
  destination: string | null;
  quantity: string;
  quantityUnit: QuantityUnit;
  circuitCount: number | null;
  coreNumbers: number[];
  distanceKm: string | null;
  rate: string | null;
  monthlyAmount: string;
  /** id บริษัทที่ใช้ร่วมของแถว (ตัดช่องว่าง/ซ้ำแล้ว) */
  sharedWith: string[];
  shareRatio: string | null;
  fiberSegmentId: string | null;
  conduitRouteId: string | null;
  bandwidthRouteId: string | null;
  note: string | null;
};

export type ParsedPhase = { phaseNo: number; effectiveStart: string; effectiveEnd: string; monthlyTotal: string; lines: ParsedLine[] };

export type ParsedGuarantee = { id: string | null; type: GuaranteeType; amount: string; validFrom: string; /** null = ไม่มีวันหมดอายุ */ validTo: string | null; note: string | null };

export type ParsedRevision = {
  revisionType: RevisionType;
  signedDate: string | null;
  documentRefs: string[];
  note: string | null;
  /** ที่ผู้ใช้กรอก — null = ให้ระบบคำนวณ 10% */
  guaranteeAmount: string | null;
  guarantees: ParsedGuarantee[];
  /** รวมบริษัทที่ใช้ร่วมของทุกแถว (ใช้เขียน RevisionSharePartner) */
  sharedWith: string[];
  phases: ParsedPhase[];
};

export type ParsedHeader = {
  contractNo: string;
  customerId: string;
  guaranteeType: GuaranteeType | null;
  regionId: string | null;
  autoRenewYears: number;
  paymentDays: number;
  note: string | null;
};

type Result<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

const txt = (s: string) => s.trim() || null;

const cleanPartners = (ids: string[]) => [...new Set(ids.map((x) => x.trim()).filter(Boolean))];

export function parseLine(l: LineDraft, i: number, path: string, errors: FieldErrors): ParsedLine | null {
  const err = (f: string, m: string) => (errors[`${path}.${f}`] = m);
  if (!l.serviceType) {
    err("serviceType", "เลือกประเภทบริการ");
    return null;
  }
  const t = l.serviceType;
  if (!l.origin.trim()) err("origin", t === "SITE" ? "ระบุสถานที่ติดตั้ง" : "ระบุต้นทาง");
  const qty = parseNum(l.quantity);
  if (!qty || qty.lte(0)) err("quantity", "ระบุจำนวนมากกว่า 0");
  const km = parseNum(l.distanceKm);
  if (km === undefined || (km && km.lte(0))) err("distanceKm", "ระยะทางไม่ถูกต้อง");
  else if (NEEDS_KM.includes(t) && !km) err("distanceKm", "ระบุระยะทาง (km)");
  const rate = parseNum(l.rate);
  if (rate === undefined || (rate && rate.lt(0))) err("rate", "อัตราไม่ถูกต้อง");
  // ท่อร้อยสายเป็นจุดเดียวได้ (ปลายทางไม่บังคับ)
  if (ROUTE_TYPES.includes(t) && t !== "CONDUIT" && !l.destination.trim()) err("destination", "ระบุปลายทาง");
  if (t === "CONDUIT" && qty && !errors[`${path}.quantity`] && (!qty.isInteger() || qty.lt(1))) err("quantity", "จำนวนท่อย่อยเป็นจำนวนเต็ม ≥ 1");
  const circuits = parseNum(l.circuitCount);
  if (circuits === undefined || (circuits && (!circuits.isInteger() || circuits.lt(1)))) err("circuitCount", "จำนวนวงจรเป็นจำนวนเต็ม ≥ 1");
  const cores = parseCoreNumbers(l.coreNumbers);
  if (cores === null) err("coreNumbers", "ใส่เลข core คั่นด้วย , เช่น 4, 11");
  else if (cores.length && UNIT_OF[t] !== "CORE") err("coreNumbers", "ระบุเลข core ได้เฉพาะบริการที่คิดตาม core");
  else if (cores.length && qty && cores.length > qty.toNumber()) err("coreNumbers", `ระบุเลข core ได้ไม่เกิน ${qty.toNumber()} core`);
  else if (cores.some((n) => n < 1)) err("coreNumbers", "เลข core เริ่มที่ 1");
  const own = parseNum(l.monthlyAmount);
  if (own === undefined || (own && own.lt(0))) err("monthlyAmount", "ยอดไม่ถูกต้อง");

  const sharedWith = cleanPartners(l.sharedWith);
  const n = 1 + sharedWith.length;
  const amount = lineAmount({ ...l, sharedWith });
  if (!amount && !errors[`${path}.monthlyAmount`]) err("monthlyAmount", "คำนวณยอดไม่ได้ — ตรวจจำนวน/ระยะทาง/อัตรา หรือกรอกยอดเอง");

  if (Object.keys(errors).some((k) => k.startsWith(`${path}.`))) return null;
  return {
    lineNo: i + 1,
    serviceType: t,
    cableType: l.cableType || (t === "OPGW" ? "OPGW" : t === "SUBMARINE" ? "SUBMARINE" : null),
    origin: l.origin.trim(),
    destination: txt(l.destination),
    quantity: qty!.toString(),
    quantityUnit: UNIT_OF[t],
    circuitCount: circuits ? circuits.toNumber() : null,
    coreNumbers: cores ?? [],
    distanceKm: km ? km.toString() : null,
    rate: rate ? rate.toFixed(2) : null,
    monthlyAmount: amount!.toFixed(2),
    sharedWith,
    shareRatio: n > 1 ? D(1).dividedBy(n).toDecimalPlaces(6).toString() : null,
    fiberSegmentId: txt(l.fiberSegmentId),
    conduitRouteId: t === "CONDUIT" ? txt(l.conduitRouteId) : null,
    bandwidthRouteId: t === "BANDWIDTH" ? txt(l.bandwidthRouteId) : null,
    note: txt(l.note),
  };
}

export function parseRevision(d: RevisionDraft): Result<ParsedRevision> {
  const errors: FieldErrors = {};
  const signedDate = d.signedDate.trim() ? parseDmyBE(d.signedDate) : null;
  if (d.signedDate.trim() && !signedDate) errors.signedDate = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
  const g = parseNum(d.guaranteeAmount);
  if (g === undefined || (g && g.lt(0))) errors.guaranteeAmount = "จำนวนเงินไม่ถูกต้อง";
  const guarantees: ParsedGuarantee[] = [];
  (d.guarantees ?? []).forEach((x, i) => {
    const path = `guarantees.${i}`;
    // รายการที่ไม่มียอด/วันที่/หมายเหตุ/ไฟล์ = ยังไม่ได้กรอก ไม่นับเป็นหลักประกัน (ค่าประเภทตั้งต้นไม่นับ) — กรอกบางส่วนจึงเป็นข้อผิดพลาด
    const blank = !x.amount.trim() && !x.validFrom.trim() && !x.validTo.trim() && !x.note.trim() && !x.noExpiry && !x.files?.length;
    if (blank) return;
    const amount = parseNum(x.amount);
    const from = parseDmyBE(x.validFrom);
    const noExpiry = !!x.noExpiry;
    const to = noExpiry ? null : parseDmyBE(x.validTo);
    if (!x.type) errors[`${path}.type`] = "เลือกประเภทหลักประกัน";
    if (!amount || amount.lte(0)) errors[`${path}.amount`] = "ระบุจำนวนเงินมากกว่า 0";
    if (!from) errors[`${path}.validFrom`] = "ระบุวันเริ่มมีผล (วว/ดด/ปปปป พ.ศ.)";
    if (!noExpiry && !to) errors[`${path}.validTo`] = "ระบุวันสิ้นสุด (วว/ดด/ปปปป พ.ศ.) หรือเลือกไม่มีวันหมดอายุ";
    if (from && to && from > to) errors[`${path}.validTo`] = "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม";
    if (x.type && amount && amount.gt(0) && from && (to || noExpiry)) guarantees.push({ id: x.id || null, type: x.type, amount: amount.toFixed(2), validFrom: from, validTo: to, note: txt(x.note) });
  });
  const guaranteeTotal = guarantees.length ? sum(guarantees.map((x) => D(x.amount))) : null;
  if (!d.phases.length) errors.phases = "ต้องมีอย่างน้อย 1 ระยะ";

  const phases: ParsedPhase[] = [];
  d.phases.forEach((p, pi) => {
    const path = `phases.${pi}`;
    const start = parseDmyBE(p.effectiveStart);
    const end = parseDmyBE(p.effectiveEnd);
    if (!start) errors[`${path}.effectiveStart`] = "ระบุวันเริ่ม (วว/ดด/ปปปป พ.ศ.)";
    if (!end) errors[`${path}.effectiveEnd`] = "ระบุวันสิ้นสุด (วว/ดด/ปปปป พ.ศ.)";
    if (start && end && start > end) errors[`${path}.effectiveEnd`] = "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม";
    const prev = phases.at(-1);
    if (start && prev && start <= prev.effectiveEnd) errors[`${path}.effectiveStart`] = `ต้องเริ่มหลังระยะที่ ${pi} สิ้นสุด`;
    if (!p.lines.length) errors[`${path}.lines`] = "ต้องมีอย่างน้อย 1 รายการ";
    const lines = p.lines.map((l, li) => parseLine(l, li, `${path}.lines.${li}`, errors));
    if (start && end && lines.every(Boolean)) {
      phases.push({ phaseNo: pi + 1, effectiveStart: start, effectiveEnd: end, monthlyTotal: computePhase(p.lines.map((l) => ({ ...l, sharedWith: cleanPartners(l.sharedWith) }))).total.toFixed(2), lines: lines as ParsedLine[] });
    } else if (start && end) {
      // ให้ตรวจลำดับวันของระยะถัดไปได้ต่อ
      phases.push({ phaseNo: pi + 1, effectiveStart: start, effectiveEnd: end, monthlyTotal: "0", lines: [] });
    }
  });

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      revisionType: d.revisionType,
      signedDate,
      documentRefs: d.documentRefs
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      note: txt(d.note),
      guaranteeAmount: guaranteeTotal ? guaranteeTotal.toFixed(2) : g ? g.toFixed(2) : null,
      guarantees,
      sharedWith: [...new Set(phases.flatMap((p) => p.lines.flatMap((l) => l.sharedWith)))],
      phases,
    },
  };
}

export const CONTRACT_NO_RE = /^บ\.\s?\d+\/\d{4}$/;

export function parseHeader(d: ContractHeaderDraft): Result<ParsedHeader> {
  const errors: FieldErrors = {};
  const no = d.contractNo.trim().replace(/\s+/g, "");
  if (!no) errors.contractNo = "ระบุเลขที่สัญญา";
  else if (!CONTRACT_NO_RE.test(no)) errors.contractNo = "รูปแบบ บ.เลขที่/ปี พ.ศ. เช่น บ.2/2569";
  if (!d.customerId) errors.customerId = "เลือกบริษัท";
  const years = Number(d.autoRenewYears || 3);
  if (!Number.isInteger(years) || years < 0 || years > 30) errors.autoRenewYears = "จำนวนปี 0–30";
  const days = Number(d.paymentDays || 45);
  if (!Number.isInteger(days) || days < 1 || days > 365) errors.paymentDays = "จำนวนวัน 1–365";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      contractNo: no,
      customerId: d.customerId,
      guaranteeType: d.guaranteeType || null,
      regionId: d.regionId || null,
      autoRenewYears: years,
      paymentDays: days,
      note: txt(d.note),
    },
  };
}

// ───────── มูลค่าทั้งสัญญา / หลักประกัน ─────────

/**
 * มูลค่าทั้งสัญญาหลังเพิ่ม revision ใหม่ = ผลรวมตารางรายเดือนของทุก revision (ครั้งใหม่ตัดของเดิมตั้งแต่ระยะแรก)
 * คืน null ถ้าคำนวณไม่ได้ (ช่วงซ้อนกัน)
 */
export function contractValueWith(previous: RevisionInput[], next: { revisionNo: number; phases: { phaseNo: number; effectiveStart: string; effectiveEnd: string; monthlyTotal: string }[] }): Money | null {
  try {
    return totalContractValue(buildTimeline([...previous, next]).segments);
  } catch {
    return null;
  }
}

export const suggestedGuarantee = (total: Money | null) => (total ? guaranteeAmount(total) : null);
