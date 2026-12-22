/**
 * ตรวจและแปลงข้อมูลจากฟอร์มเส้นทาง / สถานะ core / เลข core / ผล OTDR (pure — มี unit test)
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

export type CoreStatusInput = { status: CoreStatus; statusReason: string | null; usedBy: string | null; usedSince?: Date | null };

/**
 * สถานะที่ กบท. ตั้งเองได้ (ว่าง / กฟภ.ใช้เอง / ชำรุด) — "จอง" ทำผ่านการจองเท่านั้น
 * ทุกสถานะยกเว้นว่างต้องมีเหตุผล; กฟภ.ใช้เองต้องระบุผู้ใช้และวันที่ใช้งาน; ว่าง → ล้างเหตุผล ผู้ใช้ และวันที่
 */
export function parseCoreStatus(src: Source): Parsed<CoreStatusInput> {
  const raw = text(src, "status");
  const status = SETTABLE_CORE_STATUSES.find((s) => s === raw);
  if (!status) return { ok: false, errors: { status: "กรุณาเลือกสถานะ" } };
  if (status === "FREE") return { ok: true, data: { status, statusReason: null, usedBy: null, usedSince: null } };

  const errors: FieldErrors = {};
  const statusReason = orNull(textBlock(src, "statusReason"));
  if (!statusReason) errors.statusReason = "กรุณาระบุเหตุผล";
  else if (statusReason.length > 500) errors.statusReason = "เหตุผลยาวเกิน 500 ตัวอักษร";

  const usedBy = status === "PEA_INTERNAL" ? orNull(text(src, "usedBy")) : null;
  let usedSince: Date | null = null;
  if (status === "PEA_INTERNAL") {
    if (!usedBy) errors.usedBy = "กรุณาระบุผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ)";
    else if (usedBy.length > 200) errors.usedBy = "ยาวเกิน 200 ตัวอักษร";
    const sinceIso = parseDmyBE(text(src, "usedSince"));
    usedSince = sinceIso ? new Date(sinceIso) : null;
    if (!usedSince) errors.usedSince = "กรุณาระบุวันที่ใช้งาน (ว/ด/ปปปป พ.ศ.)";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { status, statusReason, usedBy, usedSince } };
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

export type OtdrLoss = { coreNumber: number; lossDb: string };
export type OtdrInput = { measuredAt: string; losses: OtdrLoss[] };

/**
 * ผลทดสอบ OTDR 1 ครั้ง = ไฟล์ผล (ตรวจแยกตอนอัปโหลด) + วันที่ทดสอบ + ค่า Loss ราย core (ไม่บังคับ)
 * วันที่ วว/ดด/ปปปป (พ.ศ.) ไม่เกินวันนี้; ค่า loss 0–99.99 dB; แถวที่ว่างทั้ง core และค่าถูกข้าม
 * error ของแถวใช้ path "losses.i"
 */
export function parseOtdr(f: { measuredAt: string; cores: string[]; dbs: string[] }, today: string, totalCores: number): Parsed<OtdrInput> {
  const errors: FieldErrors = {};
  const dateRaw = f.measuredAt.trim();
  const measuredAt = dateRaw ? parseDmyBE(dateRaw) : null;
  if (!dateRaw) errors.measuredAt = "กรุณาระบุวันที่ทดสอบ";
  else if (!measuredAt) errors.measuredAt = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";
  else if (measuredAt > today) errors.measuredAt = "วันที่ทดสอบต้องไม่เกินวันนี้";

  const losses: OtdrLoss[] = [];
  const seen = new Set<number>();
  const rows = Math.max(f.cores.length, f.dbs.length);
  for (let i = 0; i < rows; i++) {
    const coreRaw = (f.cores[i] ?? "").trim();
    const lossDb = (f.dbs[i] ?? "").trim();
    if (!coreRaw && !lossDb) continue;
    const coreNumber = /^\d{1,3}$/.test(coreRaw) ? Number(coreRaw) : NaN;
    if (!(coreNumber >= 1 && coreNumber <= totalCores)) errors[`losses.${i}`] = "กรุณาเลือก core";
    else if (!/^\d{1,2}(\.\d{1,2})?$/.test(lossDb)) errors[`losses.${i}`] = "ค่า loss ต้องเป็นตัวเลข 0–99.99 (dB)";
    else if (seen.has(coreNumber)) errors[`losses.${i}`] = `core ${coreNumber} ซ้ำ`;
    else {
      seen.add(coreNumber);
      losses.push({ coreNumber, lossDb });
    }
  }

  if (Object.keys(errors).length || !measuredAt) return { ok: false, errors };
  return { ok: true, data: { measuredAt, losses } };
}

/** คำอธิบายไฟล์แนบของเส้นทาง (ไม่บังคับ) */
export function parseDocTitle(src: Source): Parsed<{ title: string | null }> {
  const title = orNull(text(src, "title"));
  if (title && title.length > 200) return { ok: false, errors: { title: "คำอธิบายยาวเกิน 200 ตัวอักษร" } };
  return { ok: true, data: { title } };
}
