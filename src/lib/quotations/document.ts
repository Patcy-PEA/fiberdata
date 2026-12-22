/**
 * โมเดลเอกสาร "รายละเอียดค่าบริการ" (สิ่งที่ส่งมาด้วยของหนังสือ มท.) — pure, ใช้ร่วมกันทั้ง Word และ PDF
 * ถอดแบบจากไฟล์ตัวอย่างของ กบท. (TH Sarabun New 16pt, หมายเหตุ 14pt, ตารางกว้าง 9067 dxa)
 * ระยะ: แสดงหัว "ระยะที่ n ..." เฉพาะใบเสนอที่มีมากกว่า 1 ระยะ
 * ใช้ร่วม: แสดงคอลัมน์ "ใช้ร่วมกัน (บริษัท)" เมื่อมีแถวใดในเอกสารใช้ร่วม + หมายเหตุว่าลำดับใดใช้ร่วมกับใคร
 */
import type { ServiceType } from "@/generated/prisma/enums";
import { D, DEFAULT_RATES, formatBaht, sum, type MoneyInput } from "@/lib/billing";
import { VAT_NOTE } from "./validate";
import { SERVICE_ORDER } from "@/lib/contracts/labels";

export type DocLineInput = {
  serviceType: ServiceType;
  origin: string;
  destination: string | null;
  quantity: MoneyInput;
  circuitCount: number | null;
  distanceKm: MoneyInput | null;
  rate: MoneyInput | null;
  monthlyAmount: MoneyInput;
  sharedWith: string[];
};

export type DocInput = {
  enclosureNo: number;
  note: string | null;
  phases: { effectiveStart: string | null; effectiveEnd: string | null; monthlyTotal: MoneyInput; sectionNotes?: Record<string, string>; lines: DocLineInput[] }[];
};

export type Align = "left" | "center" | "right";
export type DocRow = { cells: string[] };
export type DocSection = {
  /** ประเภทบริการ (ใช้แยกสีในหน้าเว็บ; Word/PDF ไม่ใช้) */
  serviceType: ServiceType;
  /** "1. ค่าบริการเส้นใยแก้วนำแสง (Dark Fiber)" */
  title: string;
  rateText: string;
  headers: string[];
  /** ความกว้างคอลัมน์ (dxa) รวม = TABLE_WIDTH */
  widths: number[];
  aligns: Align[];
  rows: DocRow[];
  /** แถวส่วนเพิ่มขั้นต่ำ ADSS (Dark Fiber ที่ใช้ต่ำกว่า 30 core.km) */
  minRow: { no: string; text: string; amount: string } | null;
  totalLabel: string;
  total: string;
  /** หมายเหตุใต้ตาราง — 1 ข้อ = ไม่มีเลขนำ */
  notes: string[];
};
export type DocPhase = { heading: { label: string; rest: string } | null; totalText: string | null; /** รวมค่าบริการต่อเดือนของระยะ (ไม่รวม VAT) */ monthlyTotal: string; sections: DocSection[] };
export type QuotationDoc = { enclosure: string; title: string; phases: DocPhase[]; note: string | null };

export const TABLE_WIDTH = 9067;

// หัวตาราง 2 บรรทัดตามตัวอย่าง (BR = ขึ้นบรรทัดใหม่ในเซลล์)
export const BR = "\n";
const SHARE_HEADER = `ใช้ร่วมกัน${BR}(บริษัท)`;

type Spec = { title: string; unitText: string; qtyHeader: string; kind: "route" | "bandwidth" | "site" };
const SPEC: Record<ServiceType, Spec> = {
  DARK_FIBER: { title: "ค่าบริการเส้นใยแก้วนำแสง (Dark Fiber)", unitText: "บาทต่อ Core ต่อกิโลเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(Core)`, kind: "route" },
  OPGW: { title: "ค่าบริการเส้นใยแก้วนำแสง (OPGW)", unitText: "บาทต่อ Core ต่อกิโลเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(Core)`, kind: "route" },
  SUBMARINE: { title: "ค่าบริการเส้นใยแก้วนำแสงใต้น้ำ (Submarine)", unitText: "บาทต่อ Core ต่อกิโลเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(Core)`, kind: "route" },
  WAVELENGTH: { title: "ค่าบริการเส้นใยแก้วนำแสงแบบความยาวคลื่น (Wavelength)", unitText: "บาทต่อความยาวคลื่นต่อกิโลเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(ความยาวคลื่น)`, kind: "route" },
  CONDUIT: { title: "ค่าบริการท่อร้อยสาย", unitText: "บาทต่อท่อย่อยต่อกิโลเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(ท่อย่อย)`, kind: "route" },
  BANDWIDTH: { title: "ค่าบริการเส้นใยแก้วนำแสงแบบช่องสัญญาณ (Bandwidth)", unitText: "บาทต่อ 2 Mbps ต่อวงจรต่อเดือน", qtyHeader: "Mbps", kind: "bandwidth" },
  SITE: { title: "ค่าอำนวยการสถานที่", unitText: "บาทต่อพื้นที่ ไม่เกิน 1 ตารางเมตรต่อเดือน", qtyHeader: `จำนวน${BR}(ตู้)`, kind: "site" },
};

/** อัตราต่อหน่วยของระยะ เป็นข้อความอ่านง่าย: 1 อัตรา → "1,100.00 บาทต่อ Core …"; หลายอัตรา → ช่วง; ไม่มี → "—" */
export function serviceRateText(type: string, rates: string[]): string {
  if (type === "ADJUST") return "ผลต่างระหว่างยอดรวมของระยะกับผลรวมรายการ";
  const unit = SPEC[type as ServiceType]?.unitText;
  if (rates.length === 0 || !unit) return "—";
  if (rates.length === 1) return `${formatBaht(rates[0])} ${unit}`;
  return `หลายอัตรา (${formatBaht(rates[0])} – ${formatBaht(rates[rates.length - 1])} ${unit})`;
}

// ความกว้างคอลัมน์ตามไฟล์ตัวอย่าง (มี/ไม่มีคอลัมน์ใช้ร่วม — ไม่มี = แบ่งความกว้างให้ต้นทาง/ปลายทาง)
const WIDTHS = {
  route: { shared: [846, 1984, 1701, 906, 1079, 1134, 1417], plain: [846, 2551, 2268, 906, 1079, 1417] },
  bandwidth: { shared: [724, 1965, 2126, 850, 709, 1134, 1559], plain: [724, 2532, 2693, 850, 709, 1559] },
  site: { shared: [737, 4787, 850, 1134, 1559], plain: [724, 5934, 850, 1559] },
};

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
/** "2026-06-25" → "25 มิถุนายน 2569" */
export function thaiLongDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y + 543}`;
}

const num = (v: MoneyInput) => D(v).toString();
/** ระยะทางแสดงอย่างน้อย 2 ตำแหน่งตามตัวอย่าง: 5.9 → "5.90", 13.681 → "13.681" */
const km = (v: MoneyInput) => D(v).toFixed(Math.max(2, D(v).decimalPlaces()));

/** [1,3,4,5] → "1., 3. - 5." */
export function rangesText(nos: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < nos.length; i++) {
    let j = i;
    while (j + 1 < nos.length && nos[j + 1] === nos[j] + 1) j++;
    parts.push(j > i ? `${nos[i]}. - ${nos[j]}.` : `${nos[i]}.`);
    i = j;
  }
  return parts.join(", ");
}

/** หมายเหตุที่ผู้ใช้พิมพ์: 1 บรรทัด = 1 ข้อ (ตัดบรรทัดว่างออก) */
export const noteLines = (text: string | undefined) =>
  (text ?? "")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

/** หมายเหตุ "ลำดับที่ … ใช้บริการร่วมกับ …" จัดกลุ่มตามชุดบริษัทที่ใช้ร่วม (ระบบสร้างให้ในเอกสาร) */
export function shareNoteLines(lines: { sharedWith: string[] }[], names: Record<string, string>): string[] {
  const groups = new Map<string, number[]>();
  lines.forEach((l, i) => {
    if (!l.sharedWith.length) return;
    const key = [...l.sharedWith].sort().join("|");
    groups.set(key, [...(groups.get(key) ?? []), i + 1]);
  });
  return [...groups].map(([key, nos]) => {
    const who = key
      .split("|")
      .map((id) => names[id])
      .filter(Boolean)
      .join(" และ ");
    return `ลำดับที่ ${rangesText(nos)} บริษัทฯ ใช้บริการและรับผิดชอบค่าใช้จ่ายร่วมกับ${who}`;
  });
}

function section(no: number, type: ServiceType, lines: DocLineInput[], minAmount: MoneyInput, showShare: boolean, names: Record<string, string>, extraNotes: string[] | undefined): DocSection {
  const spec = SPEC[type];
  const rate = lines.find((l) => l.rate != null)?.rate ?? DEFAULT_RATES[type];
  const shareCell = (l: DocLineInput) => (showShare ? [String(1 + l.sharedWith.length)] : []);
  const amount = (l: DocLineInput) => formatBaht(l.monthlyAmount);
  const rows = lines.map((l, i): DocRow => {
    const seq = `${i + 1}.`;
    if (spec.kind === "site") return { cells: [seq, l.origin, num(l.quantity), ...shareCell(l), amount(l)] };
    if (spec.kind === "bandwidth") return { cells: [seq, l.origin, l.destination ?? "", num(l.quantity), String(l.circuitCount ?? 1), ...shareCell(l), amount(l)] };
    return { cells: [seq, l.origin, l.destination ?? "", num(l.quantity), l.distanceKm == null ? "" : km(l.distanceKm), ...shareCell(l), amount(l)] };
  });
  const headers =
    spec.kind === "site"
      ? ["ลำดับ", "สถานที่", spec.qtyHeader]
      : spec.kind === "bandwidth"
        ? ["ลำดับ", "ต้นทาง", "ปลายทาง", "Mbps", "วงจร"]
        : ["ลำดับ", "ต้นทาง", "ปลายทาง", spec.qtyHeader, `ระยะทาง${BR}(km)`];
  if (showShare) headers.push(SHARE_HEADER);
  headers.push(spec.kind === "route" ? `ค่าบริการ${BR}(บาท /เดือน)` : `ค่าบริการ${BR}(บาท / เดือน)`);
  const aligns: Align[] = headers.map((_, i) => (i === 0 ? "center" : i === headers.length - 1 ? "right" : i <= (spec.kind === "site" ? 1 : 2) ? "left" : "center"));
  if (spec.kind === "route") aligns[4] = "right"; // ระยะทาง ชิดขวาเหมือนตัวอย่าง

  const min = D(minAmount);
  const minRow = min.gt(0) ? { no: `${lines.length + 1}.`, text: "ค่าบำรุงรักษาเส้นใยแก้วนำแสง ในกรณีที่ใช้ต่ำกว่า 30 Core.Km", amount: formatBaht(min) } : null;

  const shareNotes = shareNoteLines(lines, names);

  return {
    serviceType: type,
    title: `${no}. ${spec.title}`,
    rateText: `อัตราค่าบริการ ${formatBaht(rate)} ${spec.unitText}`,
    headers,
    widths: showShare ? WIDTHS[spec.kind].shared : WIDTHS[spec.kind].plain,
    aligns,
    rows,
    minRow,
    totalLabel: `รวม${spec.title}`,
    total: formatBaht(sum([...lines.map((l) => l.monthlyAmount), min])),
    // ผู้ใช้แก้หมายเหตุแล้ว = ใช้รายการนั้นทั้งหมด (รวมข้อใช้ร่วมที่แก้/ลบได้); ไม่เคยแก้ = ข้อใช้ร่วม + VAT ตั้งต้น
    notes: extraNotes ?? [...shareNotes, VAT_NOTE],
  };
}

export function buildQuotationDoc(q: DocInput, partnerNames: Record<string, string>): QuotationDoc {
  const showShare = q.phases.some((p) => p.lines.some((l) => l.sharedWith.length > 0));
  const multi = q.phases.length > 1;
  return {
    enclosure: `สิ่งที่ส่งมาด้วย ${q.enclosureNo}.`,
    title: "รายละเอียดค่าบริการเส้นใยแก้วนำแสงของ กฟภ.",
    note: q.note,
    phases: q.phases.map((p, pi): DocPhase => {
      const types = [...new Set(p.lines.map((l) => l.serviceType))].sort((a, b) => SERVICE_ORDER[a] - SERVICE_ORDER[b]);
      // ส่วนเพิ่มขั้นต่ำ ADSS = ยอดระยะ − ผลรวมรายการ (computePhase คิดไว้ตอนบันทึก) — อยู่ในหมวด Dark Fiber
      const minAmount = D(p.monthlyTotal).minus(sum(p.lines.map((l) => l.monthlyAmount)));
      const when = p.effectiveStart
        ? ` ตั้งแต่วันที่ ${thaiLongDate(p.effectiveStart)} ${p.effectiveEnd ? `ถึงวันที่ ${thaiLongDate(p.effectiveEnd)}` : "เป็นต้นไป"}`
        : "";
      return {
        heading: multi ? { label: `ระยะที่ ${pi + 1}`, rest: when } : null,
        totalText: multi ? `มีค่าบริการเท่ากับ ${formatBaht(p.monthlyTotal)} บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)` : null,
        monthlyTotal: formatBaht(p.monthlyTotal),
        sections: types.map((t, si) =>
          section(
            si + 1,
            t,
            p.lines.filter((l) => l.serviceType === t),
            t === "DARK_FIBER" ? minAmount : 0,
            showShare,
            partnerNames,
            // หมายเหตุที่ผู้ใช้พิมพ์ (1 บรรทัด = 1 ข้อ) แทนหมายเหตุ VAT ตั้งต้น; ไม่เคยแก้ = undefined → ใช้ตั้งต้น
            p.sectionNotes?.[t] === undefined ? undefined : noteLines(p.sectionNotes[t]),
          ),
        ),
      };
    }),
  };
}

// ตัวตัดบรรทัดไม่รู้จักคำไทย (pdfmake ตัดเฉพาะที่ช่องว่าง, Word ตัดผิดกลางคำบางคำ) — แทรก zero-width space ระหว่างคำ
const seg = new Intl.Segmenter("th", { granularity: "word" });
const THAI = /[\u0e00-\u0e7f]/;
/** \u0e41\u0e17\u0e23\u0e01\u0e40\u0e09\u0e1e\u0e32\u0e30\u0e23\u0e2d\u0e22\u0e15\u0e48\u0e2d\u0e04\u0e33\u0e44\u0e17\u0e22\u0e01\u0e31\u0e1a\u0e04\u0e33\u0e44\u0e17\u0e22 (\u0e44\u0e21\u0e48\u0e15\u0e31\u0e14\u0e2b\u0e25\u0e31\u0e07\u0e27\u0e07\u0e40\u0e25\u0e47\u0e1a/\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02) */
export const thaiBreaks = (s: string) =>
  [...seg.segment(s)].map((x) => x.segment).reduce((out, w) => (out && THAI.test(out.at(-1)!) && THAI.test(w[0]) ? `${out}\u200b${w}` : out + w), "");
