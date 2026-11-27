/**
 * ตรวจและแปลงข้อมูลจากฟอร์มอุปกรณ์ Bandwidth / การใช้งาน port (pure — มี unit test)
 */
import type { AssetOwnerType, BandwidthDeviceKind, BandwidthServiceType } from "@/generated/prisma/enums";
import { normNode } from "@/lib/contracts/routes";
import type { FieldErrors, Parsed } from "@/lib/sites/validate";
import { DEFAULT_PORTS, MAX_PORTS, SERVICE_TYPES } from "./standard";

export type { FieldErrors, Parsed };

type Source = { get(name: string): unknown };

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const textBlock = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
};
const orNull = (s: string) => (s === "" ? null : s);

export type DeviceInput = { siteId: string; kind: BandwidthDeviceKind; name: string; standard: boolean; atOffice: boolean; portCount: number; note: string | null };

export function parseDevice(src: Source): Parsed<DeviceInput> {
  const errors: FieldErrors = {};
  const siteId = text(src, "siteId");
  if (!siteId) errors.siteId = "เลือกสถานที่ติดตั้ง";
  const kind = text(src, "kind") as BandwidthDeviceKind;
  if (!(kind in DEFAULT_PORTS)) errors.kind = "เลือกชนิดอุปกรณ์";
  const name = text(src, "name");
  if (!name) errors.name = "ระบุชื่ออุปกรณ์";
  else if (name.length > 200) errors.name = "ชื่ออุปกรณ์ยาวเกิน 200 ตัวอักษร";
  const raw = text(src, "portCount");
  const portCount = Number(raw);
  if (!raw) errors.portCount = "ระบุจำนวน port";
  else if (!Number.isInteger(portCount) || portCount < 1 || portCount > MAX_PORTS) errors.portCount = `จำนวน port ต้องเป็นจำนวนเต็ม 1–${MAX_PORTS}`;
  const note = textBlock(src, "note");
  if (note.length > 1000) errors.note = "หมายเหตุยาวเกิน 1,000 ตัวอักษร";
  if (Object.keys(errors).length) return { ok: false, errors };
  const standard = text(src, "standard") === "1";
  return { ok: true, data: { siteId, kind, name, standard, atOffice: standard && kind === "ROUTER" && text(src, "atOffice") === "1", portCount, note: orNull(note) } };
}

export type PortInput = {
  ownerType: AssetOwnerType;
  ownerCustomerId: string | null;
  ownerName: string | null;
  contractId: string | null;
  /** เส้นทางในทะเบียน (BandwidthRoute) — port ใหม่ใช้ฟิลด์นี้ */
  routeId: string | null;
  /** วงจรแบบเดิม (ข้อความ) — อ่านอย่างเดียวสำหรับหน้าวงจรเดิม; โค้ดใหม่ไม่เขียน (null) */
  lineOrigin: string | null;
  lineDestination: string | null;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
};

/** ค่าของตัวเลือกวงจรในฟอร์ม = JSON [ต้นทาง, ปลายทาง|null] */
export const circuitValue = (origin: string, destination: string | null) => JSON.stringify([origin, destination]);

function parseCircuit(v: string): [string, string | null] | null {
  try {
    const x: unknown = JSON.parse(v);
    if (Array.isArray(x) && typeof x[0] === "string" && x[0] && (x[1] === null || typeof x[1] === "string")) return [x[0], x[1] || null];
  } catch {}
  return null;
}

/** คีย์จับคู่วงจรของ port กับรายการ BANDWIDTH ในสัญญา (ไม่สนเว้นวรรค/ตัวพิมพ์) */
export const circuitKey = (origin: string, destination: string | null) => `${normNode(origin)}|${normNode(destination ?? "")}`;

export function parsePort(src: Source): Parsed<PortInput> {
  const errors: FieldErrors = {};
  const ownerType = text(src, "ownerType") as AssetOwnerType;
  let ownerCustomerId: string | null = null;
  let ownerName: string | null = null;
  let contractId: string | null = null;
  let circuit: [string, string | null] | null = null;
  const routeId = orNull(text(src, "routeId"));
  if (ownerType === "CUSTOMER") {
    ownerCustomerId = orNull(text(src, "ownerCustomerId"));
    if (!ownerCustomerId) errors.ownerCustomerId = "เลือกคู่สัญญา";
    contractId = orNull(text(src, "contractId"));
    const c = text(src, "circuit");
    if (c && !contractId) errors.circuit = "เลือกสัญญาก่อนเลือกวงจร";
    else if (c && !(circuit = parseCircuit(c))) errors.circuit = "วงจรไม่ถูกต้อง";
  } else if (ownerType === "PEA" || ownerType === "OTHER") {
    ownerName = orNull(text(src, "ownerName"));
    if (!ownerName) errors.ownerName = ownerType === "PEA" ? "ระบุระบบงานที่ใช้ port นี้" : "ระบุชื่อผู้ใช้งาน";
    else if (ownerName.length > 200) errors.ownerName = "ยาวเกิน 200 ตัวอักษร";
  } else errors.ownerType = "เลือกผู้ใช้งาน port";

  const st = text(src, "serviceType");
  const serviceType = st ? (st as BandwidthServiceType) : null;
  let serviceTypeOther: string | null = null;
  if (serviceType && !SERVICE_TYPES.includes(serviceType)) errors.serviceType = "Service type ไม่ถูกต้อง";
  else if (serviceType === "OTHER") {
    serviceTypeOther = orNull(text(src, "serviceTypeOther"));
    if (!serviceTypeOther) errors.serviceTypeOther = "ระบุว่าเป็น service type อะไร";
    else if (serviceTypeOther.length > 200) errors.serviceTypeOther = "ยาวเกิน 200 ตัวอักษร";
  }
  const note = textBlock(src, "note");
  if (note.length > 500) errors.note = "หมายเหตุยาวเกิน 500 ตัวอักษร";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { ownerType, ownerCustomerId, ownerName, contractId, routeId, lineOrigin: circuit?.[0] ?? null, lineDestination: circuit?.[1] ?? null, serviceType, serviceTypeOther, note: orNull(note) },
  };
}

export type RouteInput = {
  origin: string;
  destination: string | null;
  originSiteId: string | null;
  destinationSiteId: string | null;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

export function parseRoute(src: Source): Parsed<RouteInput> {
  const errors: FieldErrors = {};
  const origin = text(src, "origin");
  if (!origin) errors.origin = "ระบุต้นทาง";
  else if (origin.length > 200) errors.origin = "ยาวเกิน 200 ตัวอักษร";
  const destination = orNull(text(src, "destination"));
  // ฟอร์มส่ง mode=pair เมื่อเลือก "ต้นทาง → ปลายทาง" — กันบันทึกเป็นจุดเดียวโดยไม่ตั้งใจ (ไม่ส่ง mode = เหมือนเดิม)
  if (!destination && text(src, "mode") === "pair") errors.destination = "ระบุปลายทาง หรือเลือกจุดเดียว";
  else if (destination && destination.length > 200) errors.destination = "ยาวเกิน 200 ตัวอักษร";
  else if (destination && origin && normNode(destination) === normNode(origin)) errors.destination = "ปลายทางต้องไม่ซ้ำกับต้นทาง (ถ้าเป็นจุดเดียวให้เว้นว่าง)";
  const province = orNull(text(src, "province"));
  if (province && province.length > 100) errors.province = "ยาวเกิน 100 ตัวอักษร";
  const district = orNull(text(src, "district"));
  if (district && district.length > 100) errors.district = "ยาวเกิน 100 ตัวอักษร";
  const note = textBlock(src, "note");
  if (note.length > 500) errors.note = "หมายเหตุยาวเกิน 500 ตัวอักษร";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { origin, destination, originSiteId: orNull(text(src, "originSiteId")), destinationSiteId: orNull(text(src, "destinationSiteId")), regionId: orNull(text(src, "regionId")), province, district, note: orNull(note) },
  };
}
