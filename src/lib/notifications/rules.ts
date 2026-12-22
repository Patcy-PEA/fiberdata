/**
 * กฎการแจ้งเตือน — docs/REQUIREMENTS.md §9 (pure functions ทดสอบได้)
 *
 * | เหตุการณ์                                        | แจ้ง                              |
 * | เปลี่ยนอัตราค่าบริการ                              | กองการเงิน (ล่วงหน้า 30 วัน) + อีเมล |
 * | ยกเลิก/ปรับสัญญา                                  | กปร. (ยกเลิก = อีเมลด้วย)           |
 * | สัญญาใกล้ครบกำหนด 90/60 วัน, ถึงรอบ OTDR           | กบท. (60 วัน = อีเมลด้วย)           |
 * | เทคนิคเพิ่ม/แก้/ลบ core / port / ทรัพย์สิน / ท่อ ที่เกี่ยวกับบริษัท | กบท.                    |
 * | เพิ่มการจอง                                       | กบท. (เทคนิคจองให้บริษัท) / กบข. (ต้องยืนยัน) |
 * | กบข. ยืนยัน/ไม่รับการจอง                           | กบท. (ยืนยันแล้ว = รอผูกสัญญา)       |
 * | core / port ชำรุด                                  | กบข. และ กดส.                      |
 * | เพิ่มสัญญาใหม่, เพิ่มเอกสารดาวน์โหลด                  | กบข. และ กดส.                      |
 * หมวดและปุ่มจัดการของแต่ละประเภทอยู่ใน categories.ts
 */
import type { OrgUnit } from "@/generated/prisma/enums";
import type { AuditActor, ChangeEvent } from "@/lib/audit/context";
import { GUARANTEE_WARN_DAYS } from "@/lib/contracts/guarantee";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { formatDmyBE } from "@/lib/format";

export type NotificationDraft = {
  recipientUnit: OrgUnit;
  type: NotificationType;
  payload: { text: string; [k: string]: unknown };
  sendEmail: boolean;
  dedupeKey?: string;
};

export type NotificationType =
  | "RATE_CHANGED"
  | "ROUTE_CHANGED"
  | "CORE_CHANGED"
  | "CONTRACT_CANCELLED"
  | "CONTRACT_AMENDED"
  | "CONTRACT_EXPIRING"
  | "GUARANTEE_EXPIRING"
  | "OTDR_DUE"
  | "RESERVATION_CREATED"
  | "RESERVATION_CONFIRMED"
  | "RESERVATION_REJECTED"
  | "ASSET_CHANGED"
  | "FAULT"
  | "CONTRACT_CREATED"
  | "DOCUMENT_ADDED"
  | "CONNECTION_SENT";

export const RATE_NOTICE_DAYS = 30;
export const EXPIRY_THRESHOLDS = [90, 60] as const;
/** ทดสอบ OTDR ปีละ 2 ครั้ง → รอบละ 6 เดือน; แจ้งล่วงหน้า 10 วันทำการ */
export const OTDR_INTERVAL_MONTHS = 6;
export const OTDR_NOTICE_WORKDAYS = 10;

const SERVICE_TH: Record<string, string> = {
  DARK_FIBER: "Dark Fiber",
  SUBMARINE: "Submarine",
  OPGW: "OPGW",
  WAVELENGTH: "Wavelength",
  BANDWIDTH: "Bandwidth",
  SITE: "พื้นที่ติดตั้งอุปกรณ์",
  CONDUIT: "ท่อร้อยสาย",
};
const CORE_TH: Record<string, string> = {
  PENDING: "รอระบุ",
  FREE: "ว่าง",
  RESERVED: "จอง",
  IN_USE: "ใช้งาน",
  PEA_INTERNAL: "กฟภ. ใช้งาน",
  FAULTY: "ชำรุด",
};
const PORT_TH: Record<string, string> = { IN_USE: "ใช้งาน", RESERVED: "จอง", FAULTY: "ชำรุด" };

const DAY = 86_400_000;
const isoDay = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? "").slice(0, 10));
const daysBetween = (fromIso: string, toIso: string) => Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY);
/** วัน/เดือน/ปี พ.ศ. */
const thDate = (iso: string) => formatDmyBE(iso);
/** แจ้ง กบข. และ กดส. — ถ้าผู้ทำเป็นเทคนิคที่ระบุหน่วย ไม่แจ้งตัวเอง; เทคนิคที่ไม่ระบุหน่วยไม่แจ้งใครในฝั่งเทคนิค */
const toTech = (d: Omit<NotificationDraft, "recipientUnit">, actor: AuditActor): NotificationDraft[] => {
  if (actor.role === "TECH" && !actor.unit) return [];
  const units: OrgUnit[] = ["KBK", "KDS"];
  return units.filter((u) => u !== actor.unit).map((u) => ({ ...d, recipientUnit: u }));
};
/** ชื่อหน่วยของผู้ทำรายการ ใช้นำหน้าข้อความ */
const unitName = (actor: AuditActor) => (actor.role === "KBT" ? "กบท." : actor.unit === "KBK" ? "กบข." : actor.unit === "KDS" ? "กดส." : "กบข./กดส.");
const VERB = { create: "เพิ่ม", update: "แก้ไข", delete: "ลบ" } as const;
const statusArrow = (map: Record<string, string>, e: ChangeEvent) =>
  e.op === "update" && e.before?.status !== e.after?.status ? `${map[String(e.before?.status)] ?? e.before?.status} → ${map[String(e.after?.status)] ?? e.after?.status}` : undefined;
const changed = (e: ChangeEvent, fields: Set<string>) => e.op !== "update" || [...fields].some((f) => JSON.stringify(e.before?.[f] ?? null) !== JSON.stringify(e.after?.[f] ?? null));

/** แจ้งเตือนที่เกิดจากการแก้ไขข้อมูล 1 แถว (เรียกใน transaction เดียวกับการแก้ไข) */
export function notificationsForChange(e: ChangeEvent, actor: AuditActor, now: Date): NotificationDraft[] {
  const row = (e.after ?? e.before ?? {}) as Record<string, unknown>;
  const today = isoDay(now);

  switch (e.model) {
    case "RateTable": {
      if (e.op === "delete") return [];
      if (e.op === "update" && !changed(e, new Set(["rate", "effectiveFrom"]))) return [];
      const eff = isoDay(row.effectiveFrom);
      const notice = daysBetween(today, eff);
      const short = notice < RATE_NOTICE_DAYS;
      return [
        {
          recipientUnit: "FINANCE",
          type: "RATE_CHANGED",
          sendEmail: true,
          payload: {
            text: `อัตรา ${SERVICE_TH[String(row.serviceType)] ?? row.serviceType} เปลี่ยนเป็น ${row.rate} บาท/${row.unit} มีผล ${thDate(eff)}${short ? ` (แจ้งล่วงหน้า ${notice} วัน น้อยกว่า ${RATE_NOTICE_DAYS} วัน)` : ""}`,
            rateTableId: e.id,
            effectiveFrom: eff,
            noticeDays: notice,
            shortNotice: short,
          },
        },
      ];
    }

    case "Reservation": {
      // แจ้งตอนสร้าง, ตอน กบข. ยืนยัน และตอนไม่รับ — แก้ไข/ยกเลิก/ผูกสัญญา/ย้าย/ลบไม่แจ้ง
      // ข้อความสั้น: บรรทัดแรก = เหตุการณ์, subject = ชื่อบริษัท/หน่วยงาน; todo = ผู้รับต้องทำต่อ (ยืนยัน/ผูกสัญญา)
      const what = row.kind === "BANDWIDTH" ? "port Bandwidth" : "core Fiber";
      const href = row.kind === "BANDWIDTH" ? "/bandwidth?reservations=1" : "/fiber?reservations=1";
      const payload = (text: string, todo: boolean, extra: Record<string, unknown> = {}) => ({ text, subject: String(row.orgName ?? ""), reservationId: e.id, kind: row.kind, href, todo, ...extra });
      const toKbk = (text: string, todo: boolean): NotificationDraft[] =>
        actor.role === "TECH" && actor.unit !== "KDS" ? [] : [{ recipientUnit: "KBK", type: "RESERVATION_CREATED", sendEmail: false, payload: payload(text, todo) }];
      if (e.op === "create") {
        // พบว่าหน่วยงานภายนอกใช้อยู่แล้ว — ใบยืนยันแล้วทันที (ไม่มีขั้นยืนยัน) กบท. ต้องผูกสัญญาต่อ
        if (row.observed) {
          const text = `${unitName(actor)} พบว่ามีการใช้ ${what} อยู่แล้ว`;
          return actor.role === "KBT" ? toKbk(text, false) : [{ recipientUnit: "KBT", type: "RESERVATION_CREATED", sendEmail: false, payload: payload(`${text} — รอผูกสัญญา`, true) }];
        }
        if (actor.role === "KBT") return toKbk(`กบท. ขอจอง ${what} — รอยืนยัน`, true);
        // เทคนิคจอง: กบท. รับทราบเฉพาะการจองของบริษัท/บริษัท (ภายใน กฟภ. ไม่เกี่ยวกับบริษัท); กบข. ต้องยืนยัน (ถ้า กดส. เป็นผู้จอง)
        const out = toKbk(`${unitName(actor)} จอง ${what} — รอยืนยัน`, true);
        if (row.orgKind !== "INTERNAL") out.push({ recipientUnit: "KBT", type: "RESERVATION_CREATED", sendEmail: false, payload: payload(`${unitName(actor)} จอง ${what}`, false) });
        return out;
      }
      if (e.op !== "update") return [];
      if (!e.before?.confirmedAt && e.after?.confirmedAt) {
        const internal = row.orgKind === "INTERNAL";
        return [{ recipientUnit: "KBT", type: "RESERVATION_CONFIRMED", sendEmail: false, payload: payload(internal ? `ยืนยันการจอง ${what} — กฟภ. ใช้งาน` : `ยืนยันการจอง ${what} — รอผูกสัญญา`, !internal) }];
      }
      if (!e.before?.decisionNote && e.after?.decisionNote) {
        return [
          { recipientUnit: "KBT", type: "RESERVATION_REJECTED", sendEmail: false, payload: { ...payload(`ไม่รับการจอง ${what}`, false), subject: `${row.orgName} — ${String(e.after.decisionNote)}` } },
        ];
      }
      return [];
    }

    case "CoreAssignment": {
      // ชำรุด: แจ้ง กบข./กดส. ไม่ว่าใครตั้ง
      const core = row.coreNumber ? `core ${row.coreNumber}` : "core (รอระบุ)";
      if (row.status === "FAULTY" && e.before?.status !== "FAULTY") {
        return toTech(
          {
            type: "FAULT",
            sendEmail: false,
            payload: {
              text: `${core} ชำรุด`,
              subject: row.statusReason ? String(row.statusReason) : "",
              segmentId: row.segmentId,
              coreAssignmentId: e.id,
              href: row.segmentId ? `/fiber/${row.segmentId}` : "/fiber",
            },
          },
          actor,
        );
      }
      // core ที่ถูกจองไว้ (เข้า/ออก/ย้าย/ผูกสัญญา) แจ้งรวมที่ Reservation ครั้งเดียว — ไม่แจ้งราย core
      // core ที่ผูกสัญญาแล้วยังเก็บ reservationId ไว้เป็นประวัติ → สัญญาคืน core นั้นยังแจ้งตามปกติ
      const heldBefore = !!e.before?.reservationId && !e.before?.serviceLineItemId && (e.before?.status === "RESERVED" || e.before?.status === "IN_USE");
      const heldAfter = !!row.reservationId && !row.serviceLineItemId && (row.status === "RESERVED" || row.status === "IN_USE");
      if (heldBefore || heldAfter) return [];
      // เทคนิคแก้ core ที่เกี่ยวกับสัญญา (มีรายการบริการ) → แจ้ง กบท.
      if (actor.role !== "TECH") return [];
      const lineItemId = (row.serviceLineItemId ?? e.before?.serviceLineItemId) as string | null | undefined;
      if (!lineItemId || !changed(e, new Set(["status", "coreNumber", "serviceLineItemId"]))) return [];
      return [
        {
          recipientUnit: "KBT",
          type: "ASSET_CHANGED",
          sendEmail: false,
          payload: {
            text: `${unitName(actor)} ${VERB[e.op]} ${core}`,
            subject: statusArrow(CORE_TH, e) ?? "",
            lineItemId,
            segmentId: row.segmentId,
            href: row.segmentId ? `/fiber/${row.segmentId}` : "/fiber",
          },
        },
      ];
    }

    case "BandwidthPort": {
      const port = `port ${row.portNo}`;
      if (row.status === "FAULTY" && e.before?.status !== "FAULTY") {
        return toTech({ type: "FAULT", sendEmail: false, payload: { text: `${port} ชำรุด`, subject: row.note ? String(row.note) : "", deviceId: row.deviceId, bandwidthPortId: e.id } }, actor);
      }
      const held = (r: Record<string, unknown> | null) => !!r?.reservationId && !r.contractId && (r.status === "RESERVED" || r.status === "IN_USE");
      if (held(e.before) || held(e.after)) return [];
      const customerId = (row.ownerCustomerId ?? e.before?.ownerCustomerId) as string | null | undefined;
      const contractId = (row.contractId ?? e.before?.contractId) as string | null | undefined;
      if (actor.role !== "TECH" || (!customerId && !contractId) || !changed(e, new Set(["status", "portNo", "ownerCustomerId", "contractId", "routeId"]))) return [];
      return [
        {
          recipientUnit: "KBT",
          type: "ASSET_CHANGED",
          sendEmail: false,
          payload: { text: `${unitName(actor)} ${VERB[e.op]} ${port}`, subject: statusArrow(PORT_TH, e) ?? "", customerId, contractId, deviceId: row.deviceId },
        },
      ];
    }

    case "SiteAsset": {
      const customerId = (row.ownerCustomerId ?? e.before?.ownerCustomerId) as string | null | undefined;
      if (actor.role !== "TECH" || !customerId) return [];
      return [
        {
          recipientUnit: "KBT",
          type: "ASSET_CHANGED",
          sendEmail: false,
          payload: { text: `${unitName(actor)} ${VERB[e.op]}ทรัพย์สินในสถานที่`, subject: String(row.name ?? ""), customerId, siteId: row.siteId, href: `/sites/${row.siteId}` },
        },
      ];
    }

    case "DuctBooking": {
      if (actor.role !== "TECH") return [];
      return [
        {
          recipientUnit: "KBT",
          type: "ASSET_CHANGED",
          sendEmail: false,
          payload: { text: `${unitName(actor)} ${VERB[e.op]}การใช้ท่อร้อยสาย`, subject: "", customerId: row.customerId, routeId: row.routeId, href: `/ducts/${row.routeId}` },
        },
      ];
    }

    case "Contract": {
      if (e.op === "create") {
        return toTech(
          { type: "CONTRACT_CREATED", sendEmail: false, payload: { text: `เพิ่มสัญญาใหม่ ${row.contractNo}`, subject: "", contractId: e.id, customerId: row.customerId, href: `/contracts/${e.id}` } },
          actor,
        );
      }
      if (e.op !== "update") return [];
      const statusTo = e.after?.status;
      if (e.before?.status !== statusTo && statusTo === "CANCELLED") {
        return [
          {
            recipientUnit: "KPR",
            type: "CONTRACT_CANCELLED",
            sendEmail: true,
            payload: { text: `ยกเลิกสัญญา ${row.contractNo}`, contractId: e.id, href: `/contracts/${e.id}` },
          },
        ];
      }
      return [];
    }

    case "Document": {
      // เอกสารดาวน์โหลด = คลังเอกสารกลาง (หน้า "เอกสาร")
      if (e.op !== "create" || row.kind !== "LIBRARY") return [];
      return toTech(
        { type: "DOCUMENT_ADDED", sendEmail: false, payload: { text: "เพิ่มเอกสารดาวน์โหลด", subject: String(row.title ?? row.fileName ?? ""), documentId: e.id, href: "/documents" } },
        actor,
      );
    }

    case "ContractRevision": {
      if (e.op !== "create" || row.revisionType === "ORIGINAL") return [];
      const kind = row.revisionType === "AMENDMENT" ? "ข้อตกลงแก้ไขเพิ่มเติม" : "เอกสารแนบท้ายสัญญา (เปลี่ยนแปลง)";
      return [
        {
          recipientUnit: "KPR",
          type: "CONTRACT_AMENDED",
          sendEmail: false,
          payload: { text: `ปรับสัญญา: ${kind} ครั้งที่ ${row.revisionNo}`, contractId: row.contractId, revisionId: e.id, href: `/contracts/${row.contractId}` },
        },
      ];
    }

    default:
      return [];
  }
}

// ───────── แจ้งเตือนตามรอบเวลา (รันวันละครั้ง) ─────────

export type ExpiryInput = { id: string; contractNo: string; customerName: string; endDate: string | null; status: string };

/** สัญญาใกล้ครบกำหนด 90 และ 60 วัน → กบท. (dedupe ต่อสัญญาต่อเกณฑ์ รันซ้ำได้) */
export function expiryNotifications(contracts: ExpiryInput[], today: string): NotificationDraft[] {
  const out: NotificationDraft[] = [];
  for (const c of contracts) {
    if (c.status !== "ACTIVE" || !c.endDate) continue;
    const left = daysBetween(today, c.endDate);
    if (left < 0) continue;
    for (const t of EXPIRY_THRESHOLDS) {
      if (left <= t) {
        out.push({
          recipientUnit: "KBT",
          type: "CONTRACT_EXPIRING",
          sendEmail: t === 60,
          dedupeKey: `expiry:${c.id}:${t}:${c.endDate}`,
          payload: {
            text: `สัญญา ${c.contractNo} (${c.customerName}) จะครบกำหนดใน ${left} วัน (${thDate(c.endDate)})`,
            contractId: c.id,
            href: `/contracts/${c.id}`,
            daysLeft: left,
            threshold: t,
          },
        });
      }
    }
  }
  return out;
}

/** วันทำการ (จ.–ศ.) ระหว่าง from (ไม่นับ) ถึง to (นับ) — ยังไม่รวมวันหยุดนักขัตฤกษ์ */
export function workdaysBetween(fromIso: string, toIso: string): number {
  let n = 0;
  for (let t = Date.parse(fromIso) + DAY; t <= Date.parse(toIso); t += DAY) {
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

export function addMonthsIso(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

export type GuaranteeExpiryInput = { contractId: string; contractNo: string; customerName: string; guaranteeId: string; type: string; amount: string; validTo: string };

/** หลักประกันใกล้หมด (60 และ 30 วัน) → กบท. บอกว่าสัญญา/บริษัทไหน (dedupe ต่อรายการต่อเกณฑ์ต่อวันสิ้นสุด) */
export function guaranteeExpiryNotifications(items: GuaranteeExpiryInput[], today: string): NotificationDraft[] {
  const out: NotificationDraft[] = [];
  for (const g of items) {
    const left = daysBetween(today, g.validTo);
    if (left < 0) continue;
    for (const t of GUARANTEE_WARN_DAYS) {
      if (left > t) continue;
      const type = GUARANTEE_TYPE_LABEL[g.type as keyof typeof GUARANTEE_TYPE_LABEL] ?? g.type;
      out.push({
        recipientUnit: "KBT",
        type: "GUARANTEE_EXPIRING",
        sendEmail: false,
        dedupeKey: `guarantee:${g.guaranteeId}:${t}:${g.validTo}`,
        payload: {
          text: `หลักประกัน${type} ${Number(g.amount).toLocaleString("th-TH")} บาท ของสัญญา ${g.contractNo} (${g.customerName}) จะหมดอายุใน ${left} วัน (${thDate(g.validTo)})`,
          subject: `สัญญา ${g.contractNo}`,
          todo: "ต่ออายุ/เปลี่ยนหลักประกัน",
          contractId: g.contractId,
          href: `/contracts/${g.contractId}`,
          daysLeft: left,
          threshold: t,
        },
      });
    }
  }
  return out;
}

export type OtdrInput = { id: string; nodeA: string; nodeB: string; lastTestedAt: string | null; createdAt: string };

/** ถึงรอบ OTDR: ครบ 6 เดือนจากผลทดสอบล่าสุด (หรือวันสร้างช่วงสาย) แจ้ง กบท. ล่วงหน้า 10 วันทำการ */
export function otdrNotifications(segments: OtdrInput[], today: string): NotificationDraft[] {
  const out: NotificationDraft[] = [];
  for (const s of segments) {
    const due = addMonthsIso(s.lastTestedAt ?? s.createdAt, OTDR_INTERVAL_MONTHS);
    const overdue = due < today;
    if (!overdue && workdaysBetween(today, due) > OTDR_NOTICE_WORKDAYS) continue;
    out.push({
      recipientUnit: "KBT",
      type: "OTDR_DUE",
      sendEmail: false,
      dedupeKey: `otdr:${s.id}:${due}`,
      payload: {
        text: `${overdue ? "เลยรอบ" : "ถึงรอบ"}ทดสอบ OTDR ช่วงสาย ${s.nodeA} → ${s.nodeB} (กำหนด ${thDate(due)})`,
        segmentId: s.id,
        href: `/fiber/${s.id}`,
        dueDate: due,
      },
    });
  }
  return out;
}
