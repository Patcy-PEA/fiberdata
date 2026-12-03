import "server-only";
import type { OrgUnit } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formatDateTimeBE, formatNotifDateTh } from "@/lib/format";
import { CATEGORY_ACTION, categoryOf, retentionStart, type NotifCategory } from "./categories";

type Payload = Record<string, unknown>;

/** แถวแจ้งเตือนแบบเบา (ยังไม่ประกอบชื่อบริษัท/เส้นทาง) — ใช้นับ/กรอง/แบ่งหน้า */
export type NotifRow = { id: string; type: string; category: NotifCategory; unread: boolean; createdAt: Date; payload: Payload };

export type NotifView = {
  id: string;
  category: NotifCategory;
  /** ประโยคสั้น ๆ บรรทัดแรก */
  text: string;
  /** บรรทัดที่สอง: บริษัท / เส้นทาง / รายละเอียดสั้น ๆ */
  subject: string;
  /** วันนี้ / เมื่อวาน / วัน/เดือน/ปี พ.ศ. */
  dateLabel: string;
  unread: boolean;
  /** เส้นทางภายในที่ไปจัดการ/ดูต่อ */
  href?: string;
  /** ปุ่มจัดการ (เฉพาะหมวดที่ต้องทำต่อ) — actionDone = มีคนทำไปแล้ว */
  actionLabel?: string;
  actionDone?: boolean;
};

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
/** ชื่อหน้าที่ลิงก์ไป เช่น /bandwidth/… → "หน้า Bandwidth" */
const PAGE_LABEL: [string, string][] = [
  ["/bandwidth", "หน้า Bandwidth"],
  ["/fiber", "หน้า Fiber optic"],
  ["/contracts", "หน้าสัญญา"],
  ["/customers", "หน้าคู่สัญญา"],
  ["/sites", "หน้าสถานที่"],
  ["/ducts", "หน้าท่อร้อยสาย"],
  ["/rates", "อัตราค่าบริการ"],
  ["/documents", "หน้าเอกสาร"],
  ["/reservations", "หน้าการจอง"],
];
const pageLabelOf = (href?: string) => PAGE_LABEL.find(([p]) => href?.startsWith(p))?.[1];
/** ลิงก์เฉพาะเส้นทางภายใน (ขึ้นต้น "/" และไม่ใช่ "//" หรือ "/\" ที่เบราว์เซอร์ตีความเป็นโดเมนอื่น) */
const safeHref = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : undefined);

/** ข้อความเก่า "… ของ <บริษัท> — <ผล>" → แยกชื่อบริษัทไปบรรทัดที่สอง ให้อ่านได้ใน 2 บรรทัด */
export function splitLegacyText(text: string): { text: string; subject: string } | null {
  const m = text.match(/^(.+?) ของ (.+?) — (.+)$/);
  return m ? { text: `${m[1]} — ${m[3].replace("ใช้งานแล้ว รอ กบท. ผูกสัญญา", "รอผูกสัญญา")}`, subject: m[2] } : null;
}

/** แจ้งเตือนของหน่วยงานในช่วงเก็บย้อนหลัง เรียงใหม่ → เก่า */
export async function loadNotificationRows(unit: OrgUnit, now: Date): Promise<NotifRow[]> {
  const rows = await db.notification.findMany({
    where: { recipientUnit: unit, createdAt: { gte: retentionStart(now) } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: { id: true, type: true, payload: true, readAt: true, createdAt: true },
  });
  return rows.map((n) => {
    const payload = (n.payload && typeof n.payload === "object" && !Array.isArray(n.payload) ? n.payload : {}) as Payload;
    return { id: n.id, type: n.type, category: categoryOf(n.type, unit, payload), unread: n.readAt === null, createdAt: n.createdAt, payload };
  });
}

/** ประกอบข้อความสั้น + ชื่อบริษัท/เส้นทาง + สถานะปุ่มจัดการ ให้เฉพาะรายการที่จะแสดง */
export async function toViews(rows: NotifRow[], now: Date): Promise<NotifView[]> {
  const ids = (key: string) => [...new Set(rows.map((r) => str(r.payload[key])).filter((x): x is string => !!x))];
  const [segments, devices, customers, contracts, lines, reservations] = await Promise.all([
    ids("segmentId").length ? db.fiberSegment.findMany({ where: { id: { in: ids("segmentId") } }, select: { id: true, nodeA: true, nodeB: true } }) : [],
    ids("deviceId").length ? db.bandwidthDevice.findMany({ where: { id: { in: ids("deviceId") } }, select: { id: true, name: true, siteId: true, site: { select: { name: true } } } }) : [],
    ids("customerId").length ? db.customer.findMany({ where: { id: { in: ids("customerId") } }, select: { id: true, companyName: true } }) : [],
    ids("contractId").length ? db.contract.findMany({ where: { id: { in: ids("contractId") } }, select: { id: true, customer: { select: { companyName: true } } } }) : [],
    ids("lineItemId").length
      ? db.serviceLineItem.findMany({
          where: { id: { in: ids("lineItemId") } },
          select: { id: true, phase: { select: { revision: { select: { contract: { select: { customer: { select: { companyName: true } } } } } } } } },
        })
      : [],
    ids("reservationId").length ? db.reservation.findMany({ where: { id: { in: ids("reservationId") } }, select: { id: true, status: true, noContract: true } }) : [],
  ]);
  const segMap = new Map(segments.map((s) => [s.id, `${s.nodeA} → ${s.nodeB}`]));
  const devMap = new Map(devices.map((d) => [d.id, d]));
  const custMap = new Map(customers.map((c) => [c.id, c.companyName]));
  const conMap = new Map(contracts.map((c) => [c.id, c.customer.companyName]));
  const lineMap = new Map(lines.map((l) => [l.id, l.phase.revision.contract.customer.companyName]));
  const resMap = new Map(reservations.map((r) => [r.id, r]));

  return rows.map((r) => {
    const p = r.payload;
    const company =
      (str(p.customerId) && custMap.get(String(p.customerId))) || (str(p.contractId) && conMap.get(String(p.contractId))) || (str(p.lineItemId) && lineMap.get(String(p.lineItemId))) || undefined;
    const route = str(p.segmentId) ? segMap.get(String(p.segmentId)) : undefined;
    const device = str(p.deviceId) ? devMap.get(String(p.deviceId)) : undefined;
    const raw = str(p.text) ?? r.type;
    const legacy = p.subject === undefined ? splitLegacyText(raw) : null;
    const href = safeHref(p.href) ?? (device ? `/bandwidth/${device.siteId}` : undefined);
    // บรรทัดที่สอง: เปลี่ยนเป็นอะไร · ที่หน้าไหน · เมื่อไหร่ แล้วตามด้วยบริษัท/เส้นทาง/อุปกรณ์
    const subject = [str(p.actor) && `ทำโดย ${str(p.actor)}`, str(p.change), pageLabelOf(href), `${formatDateTimeBE(r.createdAt)} น.`, company, route, device ? `${device.name} · ${device.site.name}` : undefined, legacy?.subject ?? str(p.subject)]
      .filter(Boolean)
      .join(" · ");

    const label = CATEGORY_ACTION[r.category];
    let actionDone: boolean | undefined;
    if (label) {
      const res = str(p.reservationId) ? resMap.get(String(p.reservationId)) : undefined;
      // ทำเสร็จแล้ว = ใบจองไม่อยู่ในสถานะที่รอการจัดการนี้ (ยืนยันแล้ว/ผูกสัญญาแล้ว/ยกเลิก/ถูกลบ)
      actionDone = r.category === "TO_CONFIRM" ? res?.status !== "OPEN" : !(res?.status === "CONFIRMED" && !res.noContract);
    }
    return {
      id: r.id,
      category: r.category,
      text: legacy?.text ?? raw,
      subject,
      dateLabel: formatNotifDateTh(r.createdAt, now),
      unread: r.unread,
      href,
      actionLabel: label,
      actionDone,
    };
  });
}
