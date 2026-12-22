/**
 * ใบยืนยันการเชื่อมต่อระบบสื่อสาร — ตรวจข้อมูลฟอร์ม (pure ใช้ได้ทั้ง client และ server)
 * mode "draft" = บันทึกร่าง (ขอแค่เขตและชื่อบริษัท); "send" = ส่งให้ กบท. (ต้องครบ)
 */
import type { CableType, QuantityUnit, ServiceType } from "@/generated/prisma/enums";
import { SERVICE_ORDER } from "@/lib/contracts/labels";
import { DEFAULT_CABLE, UNIT_OF } from "./columns";

export type FieldErrors = Record<string, string>;

/** dataUrl = ภาพใหม่ที่เพิ่งวาด/อัปโหลด; clear = ลบลายเซ็นเดิม; ทั้งคู่ว่าง = คงของเดิม */
export type SignatureInput = { dataUrl: string | null; clear: boolean };
export const NO_SIGNATURE: SignatureInput = { dataUrl: null, clear: false };
export const MAX_SIGNATURE_BYTES = 700 * 1024;

export type ConnectionLineDraft = {
  serviceType: ServiceType;
  cableType: CableType | "";
  origin: string;
  destination: string;
  quantity: string;
  distanceKm: string;
  circuitCount: string;
  identifiers: string;
  note: string;
};

export type ConnectionDraft = {
  regionId: string;
  provinceName: string;
  siteName: string;
  /** ผูกลูกค้าเดิม ("" = พิมพ์ชื่อบริษัทใหม่) */
  customerId: string;
  companyName: string;
  repName: string;
  repPhone: string;
  /** YYYY-MM-DD ("" = ยังไม่ระบุ) */
  visitDate: string;
  preparedDate: string;
  certified: boolean;
  peaSignerName: string;
  peaSignerPosition: string;
  peaSignerDivision: string;
  peaSignDate: string;
  peaSignature: SignatureInput;
  companySignerName: string;
  companySignerPosition: string;
  companySignerDivision: string;
  companySignDate: string;
  companySignature: SignatureInput;
  lines: ConnectionLineDraft[];
};

export type ParsedConnectionLine = {
  lineNo: number;
  serviceType: ServiceType;
  cableType: CableType | null;
  origin: string;
  destination: string | null;
  quantity: string;
  quantityUnit: QuantityUnit;
  distanceKm: string | null;
  circuitCount: number | null;
  identifiers: string;
  note: string | null;
};

export type ParsedConnection = {
  regionId: string;
  provinceName: string;
  siteName: string;
  customerId: string | null;
  companyName: string;
  repName: string;
  repPhone: string;
  visitDate: string | null;
  preparedDate: string;
  certified: boolean;
  peaSignerName: string;
  peaSignerPosition: string;
  peaSignerDivision: string;
  peaSignDate: string | null;
  peaSignature: SignatureInput;
  companySignerName: string;
  companySignerPosition: string;
  companySignerDivision: string;
  companySignDate: string | null;
  companySignature: SignatureInput;
  lines: ParsedConnectionLine[];
};

export const emptyConnectionLine = (serviceType: ServiceType): ConnectionLineDraft => ({
  serviceType,
  cableType: DEFAULT_CABLE[serviceType] ?? "",
  origin: "",
  destination: "",
  quantity: "",
  distanceKm: "",
  circuitCount: "",
  identifiers: "",
  note: "",
});

export const emptyConnection = (today: string): ConnectionDraft => ({
  regionId: "",
  provinceName: "",
  siteName: "",
  customerId: "",
  companyName: "",
  repName: "",
  repPhone: "",
  visitDate: "",
  preparedDate: today,
  certified: false,
  peaSignerName: "",
  peaSignerPosition: "",
  peaSignerDivision: "",
  peaSignDate: today,
  peaSignature: NO_SIGNATURE,
  companySignerName: "",
  companySignerPosition: "",
  companySignerDivision: "",
  companySignDate: "",
  companySignature: NO_SIGNATURE,
  lines: [],
});

/** กลุ่มรายการตามประเภทบริการ เรียงตามลำดับมาตรฐาน; index = ลำดับแถวใน draft.lines (ใช้ชี้ข้อผิดพลาด) */
export function groupByService<T extends { serviceType: ServiceType }>(lines: T[]): { serviceType: ServiceType; items: { line: T; index: number }[] }[] {
  const map = new Map<ServiceType, { line: T; index: number }[]>();
  lines.forEach((line, index) => map.set(line.serviceType, [...(map.get(line.serviceType) ?? []), { line, index }]));
  return [...map.entries()].sort((a, b) => SERVICE_ORDER[a[0]] - SERVICE_ORDER[b[0]]).map(([serviceType, items]) => ({ serviceType, items }));
}

const txt = (s: string) => s.trim();
const orNull = (s: string) => txt(s) || null;
const NUM = /^\d+(\.\d+)?$/;
const num = (s: string) => txt(s).replace(/,/g, "");

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const SIGNATURE_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
function checkSignature(s: SignatureInput, key: string, errors: FieldErrors) {
  if (!s.dataUrl) return;
  if (!SIGNATURE_RE.test(s.dataUrl)) errors[key] = "ลายเซ็นต้องเป็นรูป PNG หรือ JPG";
  else if ((s.dataUrl.length - s.dataUrl.indexOf(",") - 1) * 0.75 > MAX_SIGNATURE_BYTES) errors[key] = "รูปลายเซ็นใหญ่เกินไป (ไม่เกิน 700 KB)";
}

const blankLine = (l: ConnectionLineDraft) => ![l.origin, l.destination, l.quantity, l.distanceKm, l.circuitCount, l.identifiers, l.note].some((x) => txt(x));

/** hasFile: ใบนี้แนบไฟล์ที่บริษัทกรอกมาแล้ว — ส่งได้โดยไม่ต้องกรอกจังหวัด/ผู้แทน/วันที่เข้าพื้นที่/รายการบริการ/ติ๊กรับรอง (ไฟล์คือตัวเอกสาร) */
export function parseConnection(d: ConnectionDraft, mode: "draft" | "send", opts: { hasFile?: boolean } = {}): { ok: true; data: ParsedConnection } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const send = mode === "send";
  const full = send && !opts.hasFile; // ตรวจรายละเอียดครบเฉพาะใบที่ไม่มีไฟล์แนบ
  const need = (key: keyof ConnectionDraft, msg: string) => {
    if (!txt(String(d[key]))) errors[key] = msg;
  };
  need("regionId", "เลือกเขต กฟภ.");
  need("companyName", "ระบุชื่อบริษัท");
  if (full) {
    need("provinceName", "ระบุจังหวัด");
    need("repName", "ระบุผู้แทนบริษัท");
    need("visitDate", "ระบุวันที่เข้าพื้นที่");
    if (!d.certified) errors.certified = "กดรับรองความถูกต้องก่อนส่ง";
  }
  need("preparedDate", "ระบุวันที่จัดทำ");
  for (const k of ["visitDate", "preparedDate", "peaSignDate", "companySignDate"] as const) if (txt(d[k]) && !validDate(txt(d[k]))) errors[k] = "วันที่ไม่ถูกต้อง";
  checkSignature(d.peaSignature, "peaSignature", errors);
  checkSignature(d.companySignature, "companySignature", errors);

  const kept = d.lines.map((l, index) => ({ l, index })).filter(({ l }) => full || !blankLine(l));
  if (full && kept.length === 0) errors.lines = "เพิ่มรายการใช้บริการอย่างน้อย 1 รายการ";
  const lines: ParsedConnectionLine[] = [];
  kept.forEach(({ l, index }, n) => {
    const p = `lines.${index}`;
    if (!txt(l.origin)) errors[`${p}.origin`] = l.serviceType === "SITE" ? "ระบุสถานที่" : "ระบุต้นทาง";
    const qty = num(l.quantity);
    if (!NUM.test(qty) || Number(qty) <= 0) {
      if (full || txt(l.quantity)) errors[`${p}.quantity`] = "ใส่จำนวนที่มากกว่า 0";
    }
    const km = num(l.distanceKm);
    if (txt(l.distanceKm) && !NUM.test(km)) errors[`${p}.distanceKm`] = "ระยะทางต้องเป็นตัวเลข";
    const cc = txt(l.circuitCount);
    if (cc && !/^\d+$/.test(cc)) errors[`${p}.circuitCount`] = "จำนวนวงจรต้องเป็นจำนวนเต็ม";
    lines.push({
      lineNo: n + 1,
      serviceType: l.serviceType,
      cableType: l.cableType || null,
      origin: txt(l.origin),
      destination: orNull(l.destination),
      quantity: NUM.test(qty) ? qty : "0",
      quantityUnit: UNIT_OF[l.serviceType],
      distanceKm: NUM.test(km) ? km : null,
      circuitCount: /^\d+$/.test(cc) ? Number(cc) : null,
      identifiers: txt(l.identifiers),
      note: orNull(l.note),
    });
  });
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      regionId: txt(d.regionId),
      provinceName: txt(d.provinceName),
      siteName: txt(d.siteName),
      customerId: orNull(d.customerId),
      companyName: txt(d.companyName),
      repName: txt(d.repName),
      repPhone: txt(d.repPhone),
      visitDate: orNull(d.visitDate),
      preparedDate: txt(d.preparedDate),
      certified: d.certified,
      peaSignerName: txt(d.peaSignerName),
      peaSignerPosition: txt(d.peaSignerPosition),
      peaSignerDivision: txt(d.peaSignerDivision),
      peaSignDate: orNull(d.peaSignDate),
      peaSignature: d.peaSignature,
      companySignerName: txt(d.companySignerName),
      companySignerPosition: txt(d.companySignerPosition),
      companySignerDivision: txt(d.companySignerDivision),
      companySignDate: orNull(d.companySignDate),
      companySignature: d.companySignature,
      lines,
    },
  };
}
