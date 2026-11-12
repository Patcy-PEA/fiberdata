/**
 * ตรวจและแปลงข้อมูลจากฟอร์มช่วงสาย / สถานะ core / เลข core / ผล OTDR (pure — มี unit test)
 * ค่าว่างแปลงเป็น null เพื่อเก็บลงฟิลด์ optional
 */
import type { CableType, CoreStatus } from "@/generated/prisma/enums";
import { parseDmyBE } from "@/lib/contracts/validate";
import { normNode } from "@/lib/contracts/routes";
import { CABLE_TYPES, SETTABLE_CORE_STATUSES } from "./labels";

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

type Source = { get(name: string): unknown };

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const textBlock = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const orNull = (s: string) => (s === "" ? null : s);

export const MAX_CORES = 288;

export type SegmentInput = {
  nodeA: string;
  nodeB: string;
  cableType: CableType | null;
  fiberStandard: string | null;
  totalCores: number;
  /** string ของ Decimal (km) ทศนิยมไม่เกิน 3 ตำแหน่ง */
  distanceKm: string;
  /** action ตรวจว่ามีอยู่จริง; ว่าง = หาเขตจากจังหวัด/อำเภอ */
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

export function parseSegment(src: Source): Parsed<SegmentInput> {
  const errors: FieldErrors = {};

  const nodeA = text(src, "nodeA");
  const nodeB = text(src, "nodeB");
  if (!nodeA) errors.nodeA = "กรุณาระบุต้นทาง";
  else if (nodeA.length > 200) errors.nodeA = "ยาวเกิน 200 ตัวอักษร";
  if (!nodeB) errors.nodeB = "กรุณาระบุปลายทาง";
  else if (nodeB.length > 200) errors.nodeB = "ยาวเกิน 200 ตัวอักษร";
  else if (nodeA && normNode(nodeA) === normNode(nodeB)) errors.nodeB = "ปลายทางต้องไม่ซ้ำกับต้นทาง";

  const cableRaw = text(src, "cableType");
  const cableType = cableRaw ? (CABLE_TYPES.find((c) => c.value === cableRaw)?.value ?? null) : null;
  if (cableRaw && !cableType) errors.cableType = "ชนิดสายไม่ถูกต้อง";

  const fiberStandard = orNull(text(src, "fiberStandard"));
  if (fiberStandard && fiberStandard.length > 50) errors.fiberStandard = "ยาวเกิน 50 ตัวอักษร";

  const coresRaw = text(src, "totalCores");
  const totalCores = /^\d{1,4}$/.test(coresRaw) ? Number(coresRaw) : NaN;
  if (!coresRaw) errors.totalCores = "กรุณาระบุจำนวน core";
  else if (!(totalCores >= 1 && totalCores <= MAX_CORES)) errors.totalCores = `จำนวน core ต้องเป็นจำนวนเต็ม 1–${MAX_CORES}`;

  const kmRaw = text(src, "distanceKm").replace(/,/g, "");
  if (!kmRaw) errors.distanceKm = "กรุณาระบุระยะทาง";
  else if (!/^\d{1,7}(\.\d{1,3})?$/.test(kmRaw)) errors.distanceKm = "ระยะทางต้องเป็นตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง";

  const province = orNull(text(src, "province"));
  const district = orNull(text(src, "district"));
  if (province && province.length > 100) errors.province = "ยาวเกิน 100 ตัวอักษร";
  if (district && district.length > 100) errors.district = "ยาวเกิน 100 ตัวอักษร";

  const note = orNull(textBlock(src, "note"));
  if (note && note.length > 1000) errors.note = "หมายเหตุยาวเกิน 1,000 ตัวอักษร";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { nodeA, nodeB, cableType, fiberStandard, totalCores, distanceKm: kmRaw, regionId: orNull(text(src, "regionId")), province, district, note } };
}

/** สถานะที่ กบท. ตั้งเองได้ (ว่าง / จอง / กฟภ.ใช้เอง / ชำรุด) */
export function parseCoreStatus(src: Source): Parsed<{ status: CoreStatus }> {
  const raw = text(src, "status");
  const status = SETTABLE_CORE_STATUSES.find((s) => s === raw);
  return status ? { ok: true, data: { status } } : { ok: false, errors: { status: "กรุณาเลือกสถานะ" } };
}

/**
 * เลข core จากข้อความ เช่น "4, 11" หรือ "12 14 16-19" → [4, 11] / [12, 14, 16, 17, 18, 19] (เรียง ไม่ซ้ำ)
 * ข้อความว่าง = ไม่ระบุเลข (คืนทุก core เป็นรอระบุ); รูปแบบผิด → null
 */
export function parseCoreNumbers(raw: string): number[] | null {
  const out = new Set<number>();
  for (const part of raw.split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to < from || to > MAX_CORES) return null;
    for (let n = from; n <= to; n++) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

export type LossInput = { coreNumber: number; measuredAt: string; lossDb: string };

/** ผลทดสอบ OTDR ของ core 1 แกน — วันที่ วว/ดด/ปปปป (พ.ศ.) ไม่เกินวันนี้, ค่า loss 0–99.99 dB */
export function parseLoss(src: Source, today: string): Parsed<LossInput> {
  const errors: FieldErrors = {};

  const coreRaw = text(src, "coreNumber");
  const coreNumber = /^\d{1,3}$/.test(coreRaw) ? Number(coreRaw) : NaN;
  if (!coreRaw) errors.coreNumber = "กรุณาเลือก core";
  else if (!(coreNumber >= 1)) errors.coreNumber = "เลข core ไม่ถูกต้อง";

  const dateRaw = text(src, "measuredAt");
  const measuredAt = dateRaw ? parseDmyBE(dateRaw) : null;
  if (!dateRaw) errors.measuredAt = "กรุณาระบุวันที่ทดสอบ";
  else if (!measuredAt) errors.measuredAt = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
  else if (measuredAt > today) errors.measuredAt = "วันที่ทดสอบต้องไม่เกินวันนี้";

  const lossDb = text(src, "lossDb");
  if (!lossDb) errors.lossDb = "กรุณาระบุค่า loss";
  else if (!/^\d{1,2}(\.\d{1,2})?$/.test(lossDb)) errors.lossDb = "ค่า loss ต้องเป็นตัวเลข 0–99.99 (dB)";

  if (Object.keys(errors).length || !measuredAt) return { ok: false, errors };
  return { ok: true, data: { coreNumber, measuredAt, lossDb } };
}
