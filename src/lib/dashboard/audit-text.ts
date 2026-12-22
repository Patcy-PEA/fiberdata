/**
 * แปลงบันทึกประวัติ (AuditLog) เป็นข้อความภาษาไทยที่อ่านรู้เรื่อง:
 * ใคร (บัญชี + หน่วยงาน) ทำอะไร กับอะไร ที่หน้าไหน ส่วนไหน และเปลี่ยนจากอะไรเป็นอะไร
 * — แทนการแสดงข้อมูลดิบแบบ JSON
 */
import { formatBaht } from "@/lib/billing";
import { formatDmyBE } from "@/lib/format";
import {
  CORE_STATUS_LABEL,
  DOCUMENT_KIND_LABEL,
  GUARANTEE_TYPE_LABEL,
  REVISION_TYPE_LABEL,
  SERVICE_TYPE_LABEL,
} from "@/lib/contracts/labels";
import { CUSTOMER_GROUP_LABEL, ENTITY_LABEL, FIELD_LABEL, ROLE_UNIT } from "./format";

export type AuditIn = {
  entity: string;
  entityId: string;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
  actor: string;
  role: string;
};

/** หน้าที่รายการประวัติเกี่ยวข้อง — ใช้เลือกไอคอน/สีของรายการ */
export type PageKey = "customers" | "contracts" | "quotations" | "fiber" | "sites" | "bandwidth" | "ducts" | "reservations" | "documents" | "rates" | "system";

const PAGE_KEY: Record<string, PageKey> = {
  "หน้าบริษัท": "customers",
  "หน้าสัญญา": "contracts",
  "หน้าใบเสนอค่าบริการ": "quotations",
  "หน้า Fiber optic": "fiber",
  "หน้าสถานที่": "sites",
  "หน้า Bandwidth": "bandwidth",
  "หน้าท่อร้อยสาย": "ducts",
  "หน้าการจอง": "reservations",
  "หน้าต่างการจอง": "reservations",
  "อัตราค่าบริการ": "rates",
};
export const pageKeyOf = (page: string): PageKey => PAGE_KEY[page] ?? (page.includes("เอกสาร") ? "documents" : "system");

export type AuditText = {
  /** สั้น ๆ สำหรับหัวรายการ เช่น `ลบเอกสาร "ยืนยัน"` = action + what */
  title: string;
  /** อะไรถูกทำ (ไม่รวมคำกริยา) เช่น `สถานะ · core 6 เส้นทาง A – B`, `เอกสาร "ยืนยัน"` */
  what: string;
  pageKey: PageKey;
  /** ประโยคเต็ม เช่น `demo-kbt (กบท.) ลบเอกสาร "ยืนยัน" ในหน้า Fiber optic ส่วนเอกสารแนบ` */
  sentence: string;
  action: "เพิ่ม" | "ลบ" | "กู้คืน" | "แก้ไข";
  who: string;
  page: string;
  section: string;
  /** เฉพาะการแก้ไขทีละช่อง: ป้ายของช่อง + ของอะไร (ใช้รวมหลายช่องของรายการเดียว) */
  fieldLabel?: string;
  target?: string;
  /** เฉพาะการแก้ไขทีละช่อง */
  change?: { before: string; after: string };
  /** รายละเอียดของรายการที่เพิ่ม/ลบ (ป้ายไทย ไม่ใช่ชื่อฟิลด์) */
  details: { k: string; v: string }[];
};

export type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/** หน้า + ส่วนของแต่ละตาราง */
const WHERE: Record<string, [string, string]> = {
  Customer: ["หน้าบริษัท", "ข้อมูลบริษัท"],
  CustomerContact: ["หน้าบริษัท", "ผู้ประสานงาน"],
  Contract: ["หน้าสัญญา", "ข้อมูลสัญญา"],
  Quotation: ["หน้าใบเสนอค่าบริการ", "ข้อมูลใบเสนอ"],
  QuotationPhase: ["หน้าใบเสนอค่าบริการ", "ระยะของใบเสนอ"],
  QuotationLine: ["หน้าใบเสนอค่าบริการ", "รายการค่าบริการ"],
  ContractRevision: ["หน้าสัญญา", "การแก้ไขสัญญา (Revision)"],
  RevisionSharePartner: ["หน้าสัญญา", "บริษัทที่ใช้ร่วม"],
  RevisionPhase: ["หน้าสัญญา", "ระยะของสัญญา"],
  ServiceLineItem: ["หน้าสัญญา", "รายการบริการ"],
  LineSharePartner: ["หน้าสัญญา", "บริษัทที่ใช้ร่วม"],
  FiberSegment: ["หน้า Fiber optic", "ข้อมูลเส้นทาง"],
  CoreAssignment: ["หน้า Fiber optic", "สถานะ core"],
  CoreLossRecord: ["หน้า Fiber optic", "ผลทดสอบ OTDR"],
  Reservation: ["หน้าการจอง", "การจอง"],
  RouteCostShare: ["หน้า Fiber optic", "การแบ่งค่าใช้จ่าย"],
  ConduitRoute: ["หน้าท่อร้อยสาย", "เส้นทางท่อ"],
  MainDuct: ["หน้าท่อร้อยสาย", "ท่อหลัก"],
  SubDuct: ["หน้าท่อร้อยสาย", "ท่อย่อย"],
  DuctBooking: ["หน้าท่อร้อยสาย", "การจองท่อ"],
  SiteEquipment: ["หน้าสถานที่", "อุปกรณ์ในสถานี"],
  BandwidthDevice: ["หน้า Bandwidth", "อุปกรณ์"],
  BandwidthPort: ["หน้า Bandwidth", "port"],
  BandwidthRoute: ["หน้า Bandwidth", "เส้นทาง"],
  Site: ["หน้าสถานที่", "ข้อมูลสถานที่"],
  SiteAsset: ["หน้าสถานที่", "ทรัพย์สินและอุปกรณ์"],
  RateTable: ["อัตราค่าบริการ", "ตารางอัตรา"],
};

/** เอกสารแนบ: หน้าขึ้นกับว่าแนบกับอะไร */
function documentPage(r: Rec | null): string {
  if (!r) return "เอกสาร";
  if (r.fiberSegmentId) return "หน้า Fiber optic";
  if (r.contractId || r.revisionId) return "หน้าสัญญา";
  if (r.customerId) return "หน้าบริษัท";
  if (r.ductBookingId) return "หน้าท่อร้อยสาย";
  if (r.reservationId) return "หน้าต่างการจอง";
  if (r.siteId || r.siteAssetId) return "หน้าสถานที่";
  return "หน้าเอกสาร";
}

const MONEY_FIELDS = new Set(["rate", "monthlyAmount", "monthlyTotal", "guaranteeAmount", "amount", "totalValue"]);
const NAME_FIELDS = ["contractNo", "companyName", "title", "fileName", "name", "equipmentName", "code"] as const;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T|$)/;

const STATUS_LABEL: Record<string, Record<string, string>> = {
  CoreAssignment: CORE_STATUS_LABEL,
  Contract: { ACTIVE: "ใช้งาน", CANCELLED: "ยกเลิก", EXPIRED: "หมดอายุ" },
  Customer: { ACTIVE: "ใช้งาน", INACTIVE: "ไม่ใช้งาน" },
  SubDuct: { FREE: "ว่าง", RESERVED: "จอง", IN_USE: "ใช้งาน" },
  Reservation: { OPEN: "รอ กบข. ยืนยันจอง", CONFIRMED: "ยืนยันแล้ว", LINKED: "ผูกสัญญาแล้ว", CANCELLED: "ยกเลิก" },
  BandwidthPort: { IN_USE: "ใช้งาน", RESERVED: "จอง", FAULTY: "ชำรุด" },
};

const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** ชื่อที่คนอ่านเข้าใจของรายการ เช่น เลขสัญญา ชื่อบริษัท ชื่อไฟล์ เส้นทาง A – B, core 3 */
export function recordName(entity: string, r: Rec | null): string | null {
  if (!r) return null;
  // ใบเสนอและลูก ๆ (ระยะ/รายการ) เรียกด้วยชื่อบริษัทของใบเสนอ — load.ts ใส่ไว้ใน quotationCompany
  if (entity.startsWith("Quotation") && typeof r.quotationCompany === "string") return r.quotationCompany;
  // การจอง: ของใคร + เส้นทาง/อุปกรณ์ที่จอง (load.ts ใส่ reservationRoute ไว้)
  if (entity === "Reservation" && typeof r.orgName === "string" && r.orgName)
    return `${r.orgName}${typeof r.reservationRoute === "string" && r.reservationRoute ? ` เส้นทาง ${r.reservationRoute}` : ""}`;
  if (entity === "FiberSegment" && r.nodeA && r.nodeB) return `${r.nodeA} – ${r.nodeB}`;
  if (entity === "CoreAssignment" && r.coreNumber != null)
    return `core ${r.coreNumber}${r.nodeA && r.nodeB ? ` เส้นทาง ${r.nodeA} – ${r.nodeB}` : ""}`;
  if (entity === "BandwidthPort" && r.portNo != null) return `port ${r.portNo}${typeof r.deviceName === "string" && r.deviceName ? ` อุปกรณ์ ${r.deviceName}` : ""}`;
  if (entity === "ContractRevision" && r.revisionNo != null) return `ครั้งที่ ${r.revisionNo}`;
  if (entity === "RevisionPhase" && r.phaseNo != null) return `ระยะที่ ${r.phaseNo}`;
  if (entity === "ServiceLineItem" && typeof r.serviceType === "string") return SERVICE_TYPE_LABEL[r.serviceType as keyof typeof SERVICE_TYPE_LABEL] ?? r.serviceType;
  for (const f of NAME_FIELDS) if (typeof r[f] === "string" && r[f]) return r[f] as string;
  return null;
}

/** ค่าของช่องหนึ่ง → ข้อความไทย (สถานะ วันที่ เงิน ฯลฯ) */
export function fieldValue(entity: string, field: string | null, v: unknown, names?: Map<string, string>): string {
  if (field === "reservationId") return v ? "ผูกกับการจอง" : "ไม่ผูกกับการจอง";
  if (field === "serviceLineItemId") return v ? "ผูกกับรายการบริการในสัญญา" : "ไม่ผูกกับสัญญา";
  if (v === null || v === undefined || v === "") return "ไม่ระบุ";
  // ช่องอ้างอิง (…Id) → ชื่อ เช่น เขต จังหวัด แทนรหัสภายใน
  if (field?.endsWith("Id") && typeof v === "string") return names?.get(v) ?? "รายการอื่น";
  if (typeof v === "boolean") return v ? "ใช่" : "ไม่ใช่";
  if (field === "status" && typeof v === "string") return STATUS_LABEL[entity]?.[v] ?? v;
  if (field === "customerGroup" && typeof v === "string") return CUSTOMER_GROUP_LABEL[v] ?? v;
  if (field === "ownerType" && typeof v === "string") return ({ PEA: "กฟภ.", CUSTOMER: "บริษัท", OTHER: "อื่น ๆ" } as Record<string, string>)[v] ?? v;
  if (field === "serviceType" && typeof v === "string") return SERVICE_TYPE_LABEL[v as keyof typeof SERVICE_TYPE_LABEL] ?? v;
  if (field === "kind" && typeof v === "string") return DOCUMENT_KIND_LABEL[v as keyof typeof DOCUMENT_KIND_LABEL] ?? v;
  if (field === "revisionType" && typeof v === "string") return REVISION_TYPE_LABEL[v as keyof typeof REVISION_TYPE_LABEL] ?? v;
  if (field === "guaranteeType" && typeof v === "string") return GUARANTEE_TYPE_LABEL[v as keyof typeof GUARANTEE_TYPE_LABEL] ?? v;
  if (field && MONEY_FIELDS.has(field) && (typeof v === "string" || typeof v === "number")) return `${formatBaht(v)} บาท`;
  if (typeof v === "string" && ISO_DATE.test(v)) return formatDmyBE(v.slice(0, 10));
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (isRec(v)) return recordName(entity, v) ?? (typeof v.label === "string" ? v.label : "ข้อมูลหลายช่อง");
  if (Array.isArray(v)) return v.map((x) => fieldValue(entity, field, x)).join(", ");
  return String(v);
}

/** รายละเอียดของรายการที่เพิ่ม/ลบ: เฉพาะช่องที่คนอ่านสนใจ (ไม่แสดง id / key) */
function details(entity: string, r: Rec | null): { k: string; v: string }[] {
  if (!r) return [];
  const out: { k: string; v: string }[] = [];
  const add = (k: string, field: string) => {
    if (r[field] !== null && r[field] !== undefined && r[field] !== "") out.push({ k, v: fieldValue(entity, field, r[field]) });
  };
  if (entity === "Document") {
    add("ประเภทเอกสาร", "kind");
    add("ชื่อเอกสาร", "title");
    add("ชื่อไฟล์", "fileName");
    add("วันที่ทดสอบ", "measuredAt");
    return out;
  }
  for (const [field, label] of Object.entries(FIELD_LABEL)) {
    if (field in r) add(label, field);
    if (out.length >= 6) break;
  }
  return out;
}

const MAX_CORES_SHOWN = 12;

/** ชื่อ core: 1 แกน → "core 5 เส้นทาง A – B" · หลายแกนที่กำหนดพร้อมกัน → "4 core (1, 2, 3, 4) เส้นทาง A – B" */
/** core ที่แก้พร้อมกันในครั้งเดียว: จำนวนแถว + เลข core ที่รู้ (เรียงแล้ว; core ที่ยังไม่ระบุเลขไม่อยู่ในรายการ) */
export type CoreBatch = { count: number; cores: number[] };

/**
 * ชื่อ core: 1 แกนมีเลข → "core 5 เส้นทาง A – B" · 1 แกนยังไม่ระบุเลข → "core ที่ยังไม่ระบุเลข เส้นทาง A – B"
 * หลายแกน → "4 core (1, 2, 3, 4) เส้นทาง A – B" หรือ "3 core ที่ยังไม่ระบุเลข เส้นทาง A – B"
 */
function coreLabel(r: Rec | null, batch?: CoreBatch): string | null {
  const route = r?.nodeA && r?.nodeB ? ` เส้นทาง ${r.nodeA} – ${r.nodeB}` : "";
  const count = batch?.count ?? 1;
  if (count < 2) return r?.coreNumber != null ? recordName("CoreAssignment", r) : route ? `core ที่ยังไม่ระบุเลข${route}` : null;
  const cores = batch?.cores ?? [];
  if (cores.length === 0) return `${count} core ที่ยังไม่ระบุเลข${route}`;
  const shown = cores.slice(0, MAX_CORES_SHOWN).join(", ");
  const more = cores.length > MAX_CORES_SHOWN ? ` และอีก ${cores.length - MAX_CORES_SHOWN}` : "";
  return `${count} core (${shown}${more})${route}`;
}

/**
 * @param names    รหัสอ้างอิง (เขต จังหวัด) → ชื่อ
 * @param records  entityId → ข้อมูลปัจจุบันของรายการ (ใช้ตั้งชื่อเมื่อบันทึกมีแค่ช่องเดียว เช่น ลบเส้นทางแบบ deletedAt)
 * @param batch    core ที่ถูกแก้พร้อมกันในครั้งเดียว — ใช้รวมรายการ core หลายแกน (ไม่ส่ง = แก้แกนเดียว)
 */
export function describeAudit(a: AuditIn, names?: Map<string, string>, records?: Map<string, Rec>, batch?: CoreBatch): AuditText {
  // ลบแบบเก็บประวัติ (deletedAt) = ลบ / กู้คืน — ไม่ใช่ "แก้ไขช่องวันที่ลบ"
  const softDelete = a.field === "deletedAt";
  // มี field = แก้ทีละช่อง (ค่าเดิมอาจว่าง) · ไม่มี field = เพิ่ม/ลบทั้งรายการ
  const action: AuditText["action"] = softDelete
    ? a.newValue
      ? "ลบ"
      : "กู้คืน"
    : a.field
      ? "แก้ไข"
      : a.oldValue === null
        ? "เพิ่ม"
        : a.newValue === null
          ? "ลบ"
          : "แก้ไข";
  const entityLabel = ENTITY_LABEL[a.entity] ?? a.entity;
  const unit = ROLE_UNIT[a.role] ?? a.role;
  const who = `${a.actor} (${unit})`;
  // ค่าในประวัติ (เช่น แถวที่สร้างใหม่ไม่มีชื่อเส้นทาง) + ข้อมูลปัจจุบันของรายการ เพื่อให้ได้ชื่อครบ
  const current = records?.get(a.entityId) ?? null;
  const snap = isRec(a.newValue) ? a.newValue : isRec(a.oldValue) ? a.oldValue : null;
  const rec = snap ? { ...current, ...snap } : current;
  const [page, section] =
    a.entity === "Document" ? [documentPage(rec), "เอกสารแนบ"] : (WHERE[a.entity] ?? ["ระบบ", entityLabel]);
  const where = `ใน${page}${section ? ` ส่วน${section}` : ""}`;

  // port ของ Bandwidth มีแถวเฉพาะตอนไม่ว่าง → เพิ่ม/ลบแถว = สถานะ ว่าง ↔ จอง/ใช้งาน/ชำรุด (แสดงเป็นแก้ไขสถานะเหมือน core)
  if (a.entity === "BandwidthPort" && !a.field && !softDelete && (isRec(a.newValue) || isRec(a.oldValue))) {
    const row = (isRec(a.newValue) ? a.newValue : a.oldValue) as Rec;
    const created = isRec(a.newValue);
    const free = "ว่าง";
    const status = fieldValue("BandwidthPort", "status", row.status);
    const target = recordName("BandwidthPort", rec) ?? `port ${row.portNo ?? ""}`.trim();
    const before = created ? free : status;
    const after = created ? status : free;
    return {
      title: `แก้ไขสถานะ · ${target}`,
      what: `สถานะของ ${target}`,
      fieldLabel: "สถานะ",
      target,
      pageKey: pageKeyOf(page),
      sentence: `${who} แก้ไข "สถานะ" ของ ${target} จาก "${before}" เป็น "${after}" ${where}`,
      action: "แก้ไข",
      who,
      page,
      section,
      change: { before, after },
      details: [],
    };
  }

  // กำหนดสถานะ core ครั้งแรก (แถวใหม่) → "เพิ่ม สถานะ "จอง" · core 5 เส้นทาง A – B"
  if (a.entity === "CoreAssignment" && action === "เพิ่ม") {
    const status = fieldValue("CoreAssignment", "status", rec?.status, names);
    const target = coreLabel(rec, batch);
    return {
      title: `เพิ่มสถานะ "${status}"${target ? ` · ${target}` : ""}`,
      what: `สถานะ "${status}"${target ? ` ของ ${target}` : ""}`,
      pageKey: pageKeyOf(page),
      sentence: `${who} เพิ่มสถานะ "${status}"${target ? ` ของ ${target}` : ""} ${where}`,
      action,
      who,
      page,
      section,
      details: [],
    };
  }

  // แก้ไขทีละช่อง: "แก้ไขสถานะ ในหน้า Fiber optic ส่วนสถานะ core จาก ว่าง เป็น จอง"
  if (action === "แก้ไข" && a.field) {
    // ไม่มีป้ายภาษาไทยของช่องนี้ → ไม่โชว์ชื่อฟิลด์ดิบ (เช่น reservationId) ให้ผู้ใช้เห็น
    const fieldLabel = FIELD_LABEL[a.field] ?? "ข้อมูลอื่น";
    const before = fieldValue(a.entity, a.field, a.oldValue, names);
    const after = fieldValue(a.entity, a.field, a.newValue, names);
    const target = a.entity === "CoreAssignment" ? coreLabel(rec, batch) : recordName(a.entity, rec);
    // ของอะไร: core → "core 7 เส้นทาง A – B" · อื่น ๆ → `เส้นทาง "A – B"` · ไม่รู้ชื่อ → ชื่อประเภท (ไม่ตัดชื่อด้วย …)
    const of = !target ? entityLabel : a.entity === "CoreAssignment" ? ` ${target}` : `${entityLabel} "${target}"`;
    return {
      title: `แก้ไข${fieldLabel} · ${target || entityLabel}`,
      what: target ? `${fieldLabel}ของ ${target}` : `${fieldLabel} · ${entityLabel}`,
      fieldLabel,
      target: target || entityLabel,
      pageKey: pageKeyOf(page),
      // อ่านเป็นประโยคเดียว: ใคร แก้ "ช่อง" ของอะไร จากอะไร เป็นอะไร ที่หน้าไหน ส่วนไหน
      sentence: `${who} แก้ไข "${fieldLabel}" ของ${of} จาก "${short(before, 80)}" เป็น "${short(after, 80)}" ${where}`,
      action,
      who,
      page,
      section,
      change: { before, after },
      details: [],
    };
  }

  const name = recordName(a.entity, rec);
  // ชื่อเต็มทั้งในหัวเรื่องและประโยค (ต้นทาง–ปลายทางครบ) — การ์ดรายการให้ตัดบรรทัดเอง ไม่ตัดด้วย …
  const named = name ? ` "${name}"` : "";
  // รายการที่บันทึกพร้อมกันหลายแถว (เช่น บรรทัดค่าบริการของใบเสนอ) รวมเป็นรายการเดียว "× n"
  const times = a.entity === "QuotationLine" && (batch?.count ?? 1) > 1 ? ` × ${batch!.count}` : "";
  return {
    title: `${action}${entityLabel}${times}${named}`,
    what: `${entityLabel}${times}${named}`,
    pageKey: pageKeyOf(page),
    sentence: `${who} ${action}${entityLabel}${times}${named} ${where}`,
    action,
    who,
    page,
    section,
    details: details(a.entity, rec),
  };
}
