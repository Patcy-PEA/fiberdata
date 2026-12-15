/**
 * โมเดลเอกสาร "แบบยืนยันการเชื่อมต่อระบบสื่อสาร" — pure ใช้ร่วมกันทั้ง Word และ PDF
 * null = ฟอร์มเปล่า (ทุกบริการ ประเภทละ BLANK_ROWS แถวว่าง ช่องกรอกเป็นเส้นปะให้เขียนมือ)
 */
import { CABLE_LABEL } from "@/lib/contracts/labels";
import { SERVICE_TYPES } from "@/lib/contracts/labels";
import type { ServiceType } from "@/generated/prisma/enums";
import { SERVICE_COLUMNS, SERVICE_TITLE, type ColKey } from "./columns";
import type { ParsedConnectionLine } from "./validate";

export type Align = "left" | "center" | "right";
export type Sig = { data: Buffer; type: "png" | "jpg" } | null;
export type ConnectionForDoc = {
  regionCode: string;
  provinceName: string;
  siteName: string;
  companyName: string;
  repName: string;
  repPhone: string;
  visitDate: string | null;
  preparedDate: string;
  /** ISO วันเวลาที่ส่งให้ กบท. */
  sentAt: string | null;
  certified: boolean;
  lines: ParsedConnectionLine[];
  pea: { name: string; position: string; division: string; date: string | null; signature: Sig };
  company: { name: string; position: string; division: string; date: string | null; signature: Sig };
};

export type ConnTable = { serviceType: ServiceType; title: string; headers: string[]; widths: number[]; aligns: Align[]; rows: string[][] };
/** ข้อความย่อหน้าเปิดของแบบฟอร์ม — fill = ค่าที่กรอก (ขีดเส้นใต้) หรือจุดไข่ปลาถ้ายังว่าง */
export type IntroPart = { text: string; fill?: boolean; blank?: boolean };
export type ConnectionDoc = {
  title: string;
  dates: string[];
  intro: IntroPart[];
  tablesHeading: string;
  tables: ConnTable[];
  certify: { checked: boolean; text: string };
  signers: { role: string; name: string; position: string | null; date: string; signature: Sig }[];
};

export const TABLE_WIDTH = 9067;
const NO_COL = 760;
export const BLANK_ROWS = 2;
const BLANK_TYPES: ServiceType[] = ["DARK_FIBER", "BANDWIDTH", "SITE", "CONDUIT"];

const dots = (n: number) => "…".repeat(n);

/** ชื่อบริษัทในย่อหน้าเปิด: ไม่ซ้ำคำว่า "บริษัท" ถ้าชื่อมีอยู่แล้ว */
const companyPart = (name: string | undefined | null): IntroPart => {
  const n = name?.trim();
  if (!n) return { text: "บริษัท " + dots(14), blank: true };
  return { text: n.startsWith("บริษัท") ? n : "บริษัท " + n, fill: true };
};

const MONTHS_TH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** ย่อหน้าเปิดตามแบบฟอร์มเปล่า — ใช้ทั้งไฟล์ส่งออกและตัวอย่างข้อความบนหน้าจอ (c = null → ฟอร์มเปล่า) */
export function introParts(c: Pick<ConnectionForDoc, "regionCode" | "provinceName" | "siteName" | "companyName" | "repName" | "repPhone" | "visitDate"> | null): IntroPart[] {
  const blank = c === null;
  const v = c?.visitDate ? new Date(`${c.visitDate.slice(0, 10)}T12:00:00Z`) : null;
  const fill = (s: string | undefined | null, n: number): IntroPart => (s?.trim() ? { text: s.trim(), fill: true } : { text: dots(n), blank: true });
  const t = (text: string): IntroPart => ({ text });
  // ฟอร์มเปล่าแสดงเส้นประทุกช่อง; ใบที่กรอกแล้วตัดช่องที่ว่างออกทั้งวลี
  const opt = (label: string, value: string | undefined | null, n: number): IntroPart[] => (blank || value?.trim() ? [t(label), fill(value, n)] : []);
  return [
    t("แบบฟอร์มยืนยันการเชื่อมต่อระบบสื่อสารของ กฟภ. ภายในพื้นที่ การไฟฟ้าส่วนภูมิภาค"),
    ...opt(" เขต ", c?.regionCode, 6),
    ...opt(" จังหวัด ", c?.provinceName, 8),
    ...(c?.siteName?.trim() ? [t(" สถานที่ "), fill(c.siteName, 0)] : []),
    t(" ตามที่ การไฟฟ้าส่วนภูมิภาค (กฟภ.) ได้ร่วมกับเจ้าหน้าที่ ตัวแทน "),
    companyPart(c?.companyName),
    ...(c?.repName?.trim() ? [t(" โดย คุณ "), fill(c.repName, 0)] : []),
    ...opt(" โทร ", c?.repPhone, 10),
    t(" ได้เข้าพื้นที่ของ กฟภ. เพื่อยืนยันการเชื่อมต่อระบบสื่อสาร"),
    ...(blank || v
      ? [
          t(" วันที่ "),
          fill(v ? String(v.getUTCDate()) : "", 4),
          t(" เดือน "),
          fill(v ? MONTHS_TH[v.getUTCMonth()] : "", 8),
          t(" พ.ศ. "),
          fill(v ? String(v.getUTCFullYear() + 543) : "", 6),
        ]
      : []),
    t(" สามารถสรุปรายละเอียดการใช้บริการระบบสื่อสารของ กฟภ. ได้ดังต่อไปนี้"),
  ];
}

export function longDateTh(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

const trimNum = (s: string | null) => (s === null || s === "" ? "" : String(Number(s)));
const ALIGN: Partial<Record<ColKey, Align>> = { cableType: "center", distanceKm: "center", quantity: "center", circuitCount: "center" };

function cellOf(l: ParsedConnectionLine, key: ColKey): string {
  switch (key) {
    case "cableType":
      return l.cableType ? CABLE_LABEL[l.cableType] : "";
    case "origin":
      return l.origin;
    case "destination":
      return l.destination ?? "";
    case "distanceKm":
      return trimNum(l.distanceKm);
    case "quantity":
      return trimNum(l.quantity);
    case "circuitCount":
      return l.circuitCount === null ? "" : String(l.circuitCount);
    case "identifiers":
      return l.identifiers;
    case "note":
      return l.note ?? "";
  }
}

/** Dark Fiber: บอกชนิดสายที่หัวตาราง (ADSS / Fig-8) แทนคอลัมน์ชนิดสาย */
const dfSuffix = (lines: ParsedConnectionLine[]) => {
  const kinds = [...new Set(lines.map((l) => l.cableType).filter((c): c is NonNullable<typeof c> => !!c))].map((c) => CABLE_LABEL[c]);
  return kinds.length ? ` (${kinds.join(", ")})` : "";
};

function tableOf(serviceType: ServiceType, lines: ParsedConnectionLine[], n: number): ConnTable {
  const cols = SERVICE_COLUMNS[serviceType].filter((c) => !c.optional || lines.some((l) => cellOf(l, c.key)));
  const totalW = cols.reduce((a, c) => a + c.weight, 0);
  const avail = TABLE_WIDTH - NO_COL;
  const widths = cols.map((c) => Math.round((c.weight / totalW) * avail));
  widths[widths.length - 1] += avail - widths.reduce((x, y) => x + y, 0); // เศษปัดเข้าคอลัมน์สุดท้าย
  const w = [NO_COL, ...widths];
  return {
    serviceType,
    title: `${n}. ${SERVICE_TITLE[serviceType]}${serviceType === "DARK_FIBER" ? dfSuffix(lines) : ""}`,
    headers: ["ลำดับ", ...cols.map((c) => c.label)],
    widths: w,
    aligns: ["center", ...cols.map((c) => ALIGN[c.key] ?? "left")],
    rows: (lines.length ? lines : Array.from({ length: BLANK_ROWS }, () => null)).map((l, i) => [String(i + 1), ...cols.map((c) => (l ? cellOf(l, c.key) : ""))]),
  };
}

export function buildConnectionDoc(c: ConnectionForDoc | null): ConnectionDoc {
  const blank = c === null;
  const dates = blank ? ["วันที่จัดทำ ………………………………"] : [`วันที่จัดทำ ${longDateTh(c.preparedDate)}`, ...(c.sentAt ? [`ส่งให้ กบท. เมื่อ ${longDateTh(c.sentAt)}`] : [])];
  // ฟอร์มเปล่าเป็นตามแบบของ กฟภ. 4 ตาราง; ใบที่กรอกแล้วแสดงเฉพาะบริการที่มีรายการ
  const types = SERVICE_TYPES.map((s) => s.value).filter((t) => !blank || BLANK_TYPES.includes(t));
  const groups = blank
    ? types.map((t) => ({ t, lines: [] as ParsedConnectionLine[] }))
    : types.map((t) => ({ t, lines: c.lines.filter((l) => l.serviceType === t) })).filter((g) => g.lines.length);
  // ฝั่ง กฟภ.: บรรทัดเดียวเป็น "ตำแหน่ง กอง" (เช่น ชผ.สย. กดส.ก1); ฝั่งบริษัทไม่มีบรรทัดนี้
  const signer = (role: string, s: ConnectionForDoc["pea"] | undefined, withPosition: boolean) => ({
    role,
    name: s?.name ? `(${s.name})` : "(………………………………………)",
    position: withPosition ? [s?.position, s?.division].filter((x) => x?.trim()).join(" ") || "…………………………………………" : null,
    date: s?.date ? `วันที่ ${longDateTh(s.date)}` : "วันที่ ………………………………",
    signature: s?.signature ?? null,
  });
  return {
    title: "แบบฟอร์มยืนยันการเชื่อมต่อระบบสื่อสารของ กฟภ.",
    dates,
    intro: introParts(c),
    tablesHeading: "รายการใช้บริการ",
    tables: groups.map((g, i) => tableOf(g.t, g.lines, i + 1)),
    certify: { checked: !!c?.certified, text: "ข้าพเจ้าขอรับรองว่ารายการข้างต้นถูกต้องและครบถ้วน" },
    signers: [signer("ผู้ยืนยันข้อมูล ฝั่ง กฟภ.", c?.pea, true), signer("ผู้ยืนยันข้อมูล ฝั่งบริษัท", c?.company, false)],
  };
}
