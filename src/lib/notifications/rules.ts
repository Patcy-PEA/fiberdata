/**
 * กฎการแจ้งเตือน — docs/REQUIREMENTS.md §9 (pure functions ทดสอบได้)
 *
 * | เหตุการณ์                              | แจ้ง                          |
 * | เปลี่ยนอัตราค่าบริการ                    | กองการเงิน (ล่วงหน้า 30 วัน) + อีเมล |
 * | เพิ่ม/เปลี่ยนเส้นทาง กระทบ core/วงจร     | กบข. และ กดส.                  |
 * | ยกเลิก/ปรับสัญญา                        | กปร. (ยกเลิก = อีเมลด้วย)        |
 * | สัญญาใกล้ครบกำหนด 90/60 วัน, ถึงรอบ OTDR | กบท. (60 วัน = อีเมลด้วย)        |
 */
import type { OrgUnit } from "@/generated/prisma/enums";
import type { AuditActor, ChangeEvent } from "@/lib/audit/context";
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
  | "OTDR_DUE"
  | "RESERVATION_CREATED"
  | "RESERVATION_CONFIRMED"
  | "RESERVATION_REJECTED";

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
const ROUTE_SERVICES =new Set(["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH", "BANDWIDTH"]);
const ROUTE_FIELDS = new Set(["origin", "destination", "quantity", "circuitCount", "coreNumbers", "distanceKm", "fiberSegmentId", "serviceType"]);
const SEGMENT_FIELDS = new Set(["nodeA", "nodeB", "cableType", "totalCores", "distanceKm", "regionId", "deletedAt"]);

const DAY = 86_400_000;
const isoDay = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? "").slice(0, 10));
const daysBetween = (fromIso: string, toIso: string) => Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY);
/** วัน/เดือน/ปี พ.ศ. */
const thDate = (iso: string) => formatDmyBE(iso);
const toTech = (d: Omit<NotificationDraft, "recipientUnit">): NotificationDraft[] => [
  { ...d, recipientUnit: "KBK" },
  { ...d, recipientUnit: "KDS" },
];
const changed = (e: ChangeEvent, fields: Set<string>) =>
  e.op !== "update" || [...fields].some((f) => JSON.stringify(e.before?.[f] ?? null) !== JSON.stringify(e.after?.[f] ?? null));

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

    case "FiberSegment": {
      if (!changed(e, SEGMENT_FIELDS)) return [];
      // ลบแบบซ่อน (deletedAt) = ลบ
      const hidden = e.op === "update" && !e.before?.deletedAt && !!e.after?.deletedAt;
      const verb = e.op === "create" ? "เพิ่ม" : e.op === "delete" || hidden ? "ลบ" : "แก้ไข";
      return toTech({
        type: "ROUTE_CHANGED",
        sendEmail: false,
        payload: { text: `${verb}ช่วงสาย ${row.nodeA} → ${row.nodeB}`, segmentId: e.id },
      });
    }

    case "ServiceLineItem": {
      if (!ROUTE_SERVICES.has(String(row.serviceType)) || !changed(e, ROUTE_FIELDS)) return [];
      const verb = e.op === "create" ? "เพิ่ม" : e.op === "delete" ? "ยกเลิก" : "เปลี่ยน";
      const route = row.destination ? `${row.origin} → ${row.destination}` : String(row.origin);
      return toTech({
        type: "ROUTE_CHANGED",
        sendEmail: false,
        payload: { text: `${verb}เส้นทาง ${SERVICE_TH[String(row.serviceType)]} ${route} — ตรวจสอบ core/วงจร`, lineItemId: e.id },
      });
    }

    case "Reservation": {
      // แจ้งตอนสร้าง (รอ กบข. ยืนยัน), ตอน กบข. ยืนยัน และตอนไม่รับ — แก้ไข/ยกเลิก/ผูกสัญญา/ย้ายไม่แจ้ง (ตัวเลขรายการไม่ใส่ในข้อความ)
      const what = row.kind === "BANDWIDTH" ? "port Bandwidth" : "core Fiber";
      const href = row.kind === "BANDWIDTH" ? "/bandwidth?reservations=1" : "/fiber?reservations=1";
      const payload = (text: string) => ({ text, reservationId: e.id, kind: row.kind, href });
      if (e.op === "create") {
        const by = `${row.orgName} (${row.requesterName}${row.phone ? ` โทร ${row.phone}` : ""})`;
        // พบว่าหน่วยงานภายนอกใช้อยู่แล้ว — ใบยืนยันแล้วทันที แจ้งอีกฝ่ายครั้งเดียว (ไม่มีขั้นยืนยัน)
        if (row.observed) {
          const who = actor.role === "KBT" ? "กบท." : "กบข./กดส.";
          const draft = { type: "RESERVATION_CREATED", sendEmail: false, payload: payload(`${who} บันทึกว่า ${by} ใช้ ${what} อยู่แล้ว — รอผูกสัญญา`) } as const;
          return actor.role === "KBT" ? toTech(draft) : [{ ...draft, recipientUnit: "KBT" }];
        }
        if (actor.role === "KBT") return toTech({ type: "RESERVATION_CREATED", sendEmail: false, payload: payload(`กบท. ขอจองให้ ${by} ${what} — รอ กบข. ยืนยัน`) });
        return [{ recipientUnit: "KBT", type: "RESERVATION_CREATED", sendEmail: false, payload: payload(`กบข./กดส. จองให้ ${by} ${what} — รอ กบข. ยืนยัน`) }];
      }
      if (e.op !== "update") return [];
      if (!e.before?.confirmedAt && e.after?.confirmedAt) {
        const then = row.orgKind === "INTERNAL" ? "เป็น กฟภ. ใช้งาน" : "ใช้งานแล้ว รอ กบท. ผูกสัญญา";
        return [{ recipientUnit: "KBT", type: "RESERVATION_CONFIRMED", sendEmail: false, payload: payload(`กบข./กดส. ยืนยันการจอง ${what} ของ ${row.orgName} — ${then}`) }];
      }
      if (!e.before?.decisionNote && e.after?.decisionNote) {
        return [{ recipientUnit: "KBT", type: "RESERVATION_REJECTED", sendEmail: false, payload: payload(`กบข./กดส. ไม่รับการจอง ${what} ของ ${row.orgName} — ${String(e.after.decisionNote)}`) }];
      }
      return [];
    }

    case "CoreAssignment": {
      // core ที่ถูกจองไว้ (เข้า/ออก/ย้าย/ผูกสัญญา) แจ้งรวมที่ Reservation ครั้งเดียว — ไม่แจ้งราย core
      // core ที่ผูกสัญญาแล้วยังเก็บ reservationId ไว้เป็นประวัติ → สัญญาคืน core นั้นยังแจ้งตามปกติ
      // + core ของใบที่ยืนยันแล้ว (ใช้งานไม่มีสัญญา คง reservationId) ถูกผูกสัญญา/ยกเลิก — สถานะการจองแจ้งที่ Reservation แล้ว
      const heldBefore = !!e.before?.reservationId && !e.before?.serviceLineItemId && (e.before?.status === "RESERVED" || e.before?.status === "IN_USE");
      // + core ที่เข้าสถานะถูกใบถือ (หลังเปลี่ยนมี reservationId ไม่มีรายการบริการ: จอง / ใช้งานที่ใบพบการใช้งานบันทึก)
      const heldAfter = !!row.reservationId && !row.serviceLineItemId && (row.status === "RESERVED" || row.status === "IN_USE");
      if (heldBefore || heldAfter) return [];
      // กบท. กำหนดสถานะ core → แจ้งฝ่ายเทคนิค (ฝ่ายเทคนิคแก้เองไม่ต้องแจ้งตัวเอง)
      if (actor.role !== "KBT" || !changed(e, new Set(["status", "coreNumber", "serviceLineItemId"]))) return [];
      // สร้าง/ลบ core ว่าง (FREE) หรือ core รอระบุ (PENDING) = โครงสร้างของช่วงสายหรือรายการบริการ
      // ซึ่งแจ้งเป็น ROUTE_CHANGED ที่ FiberSegment/ServiceLineItem ไปแล้วครั้งเดียว — ไม่แจ้งซ้ำราย core
      // (24 core = 48 แจ้งเตือน; สัญญาขอ 4 core = 8 แจ้งเตือน)
      if (e.op !== "update" && (row.status === "FREE" || row.status === "PENDING")) return [];
      const core = row.coreNumber ? `core ${row.coreNumber}` : "core (รอระบุ)";
      const status = CORE_TH[String(row.status)] ?? String(row.status);
      const who = row.usedBy ? ` (${row.usedBy})` : "";
      const why = row.statusReason ? ` — ${row.statusReason}` : "";
      return toTech({
        type: "CORE_CHANGED",
        sendEmail: false,
        payload: { text: `กบท. ปรับสถานะ ${core} เป็น ${status}${who}${why}`, segmentId: row.segmentId, coreAssignmentId: e.id },
      });
    }

    case "Contract": {
      if (e.op !== "update") return [];
      const statusTo = e.after?.status;
      if (e.before?.status !== statusTo && statusTo === "CANCELLED") {
        return [
          {
            recipientUnit: "KPR",
            type: "CONTRACT_CANCELLED",
            sendEmail: true,
            payload: { text: `ยกเลิกสัญญา ${row.contractNo}`, contractId: e.id },
          },
        ];
      }
      return [];
    }

    case "ContractRevision": {
      if (e.op !== "create" || row.revisionType === "ORIGINAL") return [];
      const kind = row.revisionType === "AMENDMENT" ? "ข้อตกลงแก้ไขเพิ่มเติม" : "เอกสารแนบท้ายสัญญา (เปลี่ยนแปลง)";
      return [
        {
          recipientUnit: "KPR",
          type: "CONTRACT_AMENDED",
          sendEmail: false,
          payload: { text: `ปรับสัญญา: ${kind} ครั้งที่ ${row.revisionNo}`, contractId: row.contractId, revisionId: e.id },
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
        dueDate: due,
      },
    });
  }
  return out;
}
