/**
 * ตรวจและแปลงข้อมูลจากฟอร์มอุปกรณ์ Bandwidth / การใช้งาน port (pure — มี unit test)
 */
import type { AssetOwnerType, BandwidthDeviceKind, BandwidthPortStatus, BandwidthServiceType } from "@/generated/prisma/enums";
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
  /** IN_USE (มีผู้ใช้ — ownerType บังคับ) | RESERVED จอง | FAULTY ชำรุด (สองอย่างหลังไม่มีผู้ใช้ ต้องระบุเหตุผลใน note) */
  status: BandwidthPortStatus;
  ownerType: AssetOwnerType | null;
  ownerCustomerId: string | null;
  ownerName: string | null;
  /** ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ) ของ port กฟภ.; ownerName = ระบบงาน — parsePort ใส่ให้เสมอ (null สำหรับชนิดอื่น); ผู้เรียกอื่น (เช่น ผูกจากการจอง) ไม่ส่งได้ = ไม่แตะค่าเดิม */
  ownerUnit?: string | null;
  contractId: string | null;
  /** เส้นทางในทะเบียน (BandwidthRoute) — ไม่เขียน lineOrigin/lineDestination (คอลัมน์วงจรแบบเดิม อ่านอย่างเดียว) */
  routeId: string | null;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
};

export function parsePort(src: Source): Parsed<PortInput> {
  const errors: FieldErrors = {};
  // ไม่ส่ง status = IN_USE (ฟอร์มเดิมของหน้าอุปกรณ์ไม่มีช่องนี้)
  const status = (text(src, "status") || "IN_USE") as BandwidthPortStatus;
  if (status !== "IN_USE" && status !== "RESERVED" && status !== "FAULTY") return { ok: false, errors: { status: "สถานะ port ไม่ถูกต้อง" } };
  if (status !== "IN_USE") {
    // ชำรุด/จอง: ไม่มีผู้ใช้/สัญญา/service type — เหตุผล (note) บังคับ; เส้นทางผูกได้เฉพาะ "จอง" (จองให้เส้นทางนั้น)
    const reason = textBlock(src, "note");
    if (!reason) errors.note = status === "FAULTY" ? "ระบุอาการ/เหตุผลที่ชำรุด" : "ระบุว่าจองให้ใคร/เพื่ออะไร";
    else if (reason.length > 500) errors.note = "หมายเหตุยาวเกิน 500 ตัวอักษร";
    if (Object.keys(errors).length) return { ok: false, errors };
    return { ok: true, data: { status, ownerType: null, ownerCustomerId: null, ownerName: null, ownerUnit: null, contractId: null, routeId: status === "RESERVED" ? orNull(text(src, "routeId")) : null, serviceType: null, serviceTypeOther: null, note: reason } };
  }
  const ownerType = text(src, "ownerType") as AssetOwnerType;
  let ownerCustomerId: string | null = null;
  let ownerName: string | null = null;
  let ownerUnit: string | null = null;
  let contractId: string | null = null;
  const routeId = orNull(text(src, "routeId"));
  if (ownerType === "CUSTOMER") {
    ownerCustomerId = orNull(text(src, "ownerCustomerId"));
    if (!ownerCustomerId) errors.ownerCustomerId = "เลือกคู่สัญญา";
    contractId = orNull(text(src, "contractId"));
  } else if (ownerType === "PEA" || ownerType === "OTHER") {
    ownerName = orNull(text(src, "ownerName"));
    if (!ownerName) errors.ownerName = ownerType === "PEA" ? "ระบุระบบงานที่ใช้ port นี้" : "ระบุชื่อผู้ใช้งาน";
    else if (ownerName.length > 200) errors.ownerName = "ยาวเกิน 200 ตัวอักษร";
    if (ownerType === "PEA") {
      ownerUnit = orNull(text(src, "ownerUnit"));
      // บังคับเฉพาะฟอร์มที่มีช่องนี้ (แผง port หน้าเส้นทาง); ฟอร์มหน้าอุปกรณ์เดิมไม่ส่งช่องนี้ = ไม่บังคับ
      if (!ownerUnit && src.get("ownerUnit") != null) errors.ownerUnit = "ระบุผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ)";
      else if (ownerUnit && ownerUnit.length > 200) errors.ownerUnit = "ยาวเกิน 200 ตัวอักษร";
    }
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
    data: { status, ownerType, ownerCustomerId, ownerName, ownerUnit, contractId, routeId, serviceType, serviceTypeOther, note: orNull(note) },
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
