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
  pea: { name: string; position: string; date: string | null; signature: Sig };
  company: { name: string; position: string; date: string | null; signature: Sig };
};

export type ConnTable = { serviceType: ServiceType; title: string; headers: string[]; widths: number[]; aligns: Align[]; rows: string[][] };
export type ConnectionDoc = {
  title: string;
  org: string;
  dates: string[];
  sections: { heading: string; rows: { label: string; value: string }[] }[];
  tablesHeading: string;
  tables: ConnTable[];
  certify: { checked: boolean; text: string };
  signers: { role: string; name: string; position: string; date: string; signature: Sig }[];
};

export const TABLE_WIDTH = 9067;
const NO_COL = 520;
export const BLANK_ROWS = 2;
const DOTS = "………………………………………";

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

function tableOf(serviceType: ServiceType, lines: ParsedConnectionLine[], n: number): ConnTable {
  const cols = SERVICE_COLUMNS[serviceType];
  const totalW = cols.reduce((a, c) => a + c.weight, 0);
  const avail = TABLE_WIDTH - NO_COL;
  const widths = cols.map((c) => Math.round((c.weight / totalW) * avail));
  widths[widths.length - 1] += avail - widths.reduce((x, y) => x + y, 0); // เศษปัดเข้าคอลัมน์สุดท้าย
  const w = [NO_COL, ...widths];
  return {
    serviceType,
    title: `4.${n} ${SERVICE_TITLE[serviceType]}`,
    headers: ["ที่", ...cols.map((c) => c.label)],
    widths: w,
    aligns: ["center", ...cols.map((c) => ALIGN[c.key] ?? "left")],
    rows: (lines.length ? lines : Array.from({ length: BLANK_ROWS }, () => null)).map((l, i) => [String(i + 1), ...cols.map((c) => (l ? cellOf(l, c.key) : ""))]),
  };
}

export function buildConnectionDoc(c: ConnectionForDoc | null): ConnectionDoc {
  const blank = c === null;
  const val = (s: string | undefined | null) => s || DOTS;
  const dates = blank ? ["วันที่จัดทำ ………………………………"] : [`วันที่จัดทำ ${longDateTh(c.preparedDate)}`, ...(c.sentAt ? [`ส่งให้ กบท. เมื่อ ${longDateTh(c.sentAt)}`] : [])];
  const types = SERVICE_TYPES.map((s) => s.value);
  const groups = blank
    ? types.map((t) => ({ t, lines: [] as ParsedConnectionLine[] }))
    : types.map((t) => ({ t, lines: c.lines.filter((l) => l.serviceType === t) })).filter((g) => g.lines.length);
  const signer = (role: string, s: ConnectionForDoc["pea"] | undefined) => ({
    role,
    name: s?.name ? `(${s.name})` : "(………………………………………)",
    position: s?.position ? `ตำแหน่ง ${s.position}` : "ตำแหน่ง ………………………………",
    date: s?.date ? `วันที่ ${longDateTh(s.date)}` : "วันที่ ………………………………",
    signature: s?.signature ?? null,
  });
  return {
    title: "แบบยืนยันการเชื่อมต่อระบบสื่อสาร",
    org: "การไฟฟ้าส่วนภูมิภาค",
    dates,
    sections: [
      { heading: "1. พื้นที่ที่เข้าตรวจสอบ", rows: [{ label: "เขต กฟภ.", value: val(c?.regionCode) }, { label: "จังหวัด", value: val(c?.provinceName) }, { label: "สถานที่", value: val(c?.siteName) }] },
      { heading: "2. บริษัทที่ร่วมตรวจสอบ", rows: [{ label: "ชื่อบริษัท", value: val(c?.companyName) }, { label: "ผู้แทนบริษัท", value: val(c?.repName) }, { label: "โทรศัพท์", value: val(c?.repPhone) }] },
      { heading: "3. เข้าพื้นที่ กฟภ. เพื่อเชื่อมต่อระบบสื่อสาร", rows: [{ label: "วันที่", value: c?.visitDate ? longDateTh(c.visitDate) : DOTS }] },
    ],
    tablesHeading: "4. รายการใช้บริการ",
    tables: groups.map((g, i) => tableOf(g.t, g.lines, i + 1)),
    certify: { checked: !!c?.certified, text: "ข้าพเจ้าขอรับรองว่ารายการข้างต้นถูกต้องและครบถ้วน" },
    signers: [signer("ผู้ยืนยันข้อมูล ฝั่ง กฟภ.", c?.pea), signer("ผู้ยืนยันข้อมูล ฝั่งบริษัท", c?.company)],
  };
}
