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
  /** id ของแจ้งเตือนทุกแถวที่รวมอยู่ในรายการนี้ (อย่างน้อย 1) — ใช้ทำเครื่องหมายว่าอ่านพร้อมกัน */
  ids: string[];
  /** กุญแจรวมรายการที่คล้ายกัน (ภายใน) */
  mergeKey?: string;
  category: NotifCategory;
  /** ประโยคสั้น ๆ บรรทัดแรก */
  text: string;
  /** บรรทัดที่สอง: บริษัท / เส้นทาง / รายละเอียดสั้น ๆ */
  subject: string;
  /** ของใคร (เน้นตัวหนา): ชื่อบริษัท · เลขสัญญา · เส้นทาง + เลข core/port ที่เกี่ยวข้อง */
  who?: { company?: string; contractNo?: string; detail?: string };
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
  ["/customers", "หน้าบริษัท"],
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
  return mergeViews(await buildViews(rows, now));
}

/** รวมแจ้งเตือนที่เกิดจากเหตุเดียวกัน (เรียงใหม่→เก่าอยู่แล้ว) → แถวเดียว "<ข้อความล่าสุด> และอีก n รายการ" */
export function mergeViews(views: NotifView[]): NotifView[] {
  const out: NotifView[] = [];
  const at = new Map<string, number>();
  for (const v of views) {
    const i = v.mergeKey ? at.get(v.mergeKey) : undefined;
    if (i === undefined) {
      if (v.mergeKey) at.set(v.mergeKey, out.length);
      out.push({ ...v });
      continue;
    }
    const m = out[i];
    m.ids.push(...v.ids);
    m.unread = m.unread || v.unread;
  }
  return out.map((v) => {
    if (v.ids.length < 2) return v;
    const texts = views.filter((x) => x.mergeKey === v.mergeKey).map((x) => x.text);
    if (texts.every((t) => t === v.text)) return { ...v, text: `${v.text} × ${v.ids.length}` };
    // ข้อความต่างกันแค่เลขท้าย (port 1 / port 2 …) → "… port 1, 2, 3"
    const parts = texts.map((t) => /^(.*?)(\d+)$/.exec(t));
    if (parts.every((m) => m && m[1] === parts[0]![1])) {
      const nums = [...new Set(parts.map((m) => Number(m![2])))].sort((x, y) => x - y);
      return { ...v, text: `${parts[0]![1]}${nums.join(", ")}` };
    }
    return { ...v, text: `${v.text} และอีก ${v.ids.length - 1} รายการ` };
  });
}

/** เส้นทางกับเลข core / อุปกรณ์กับเลข port ที่ใบจองถือไว้ เช่น "A → B core 1, 2" (ยังไม่ระบุเลข = "core รอระบุเลข") */
export function reservationDetail(r: {
  cores: { coreNumber: number | null; segment: { nodeA: string; nodeB: string } }[];
  ports: { portNo: number; device: { name: string; site: { name: string } } }[];
}): string | undefined {
  const group = <T,>(items: T[], key: (t: T) => string, num: (t: T) => number | null, unit: string) => {
    const m = new Map<string, (number | null)[]>();
    for (const i of items) m.set(key(i), [...(m.get(key(i)) ?? []), num(i)]);
    return [...m].map(([k, ns]) => {
      const nums = ns.filter((n): n is number => n !== null).sort((a, b) => a - b);
      const pending = ns.length - nums.length;
      return `${k} ${unit} ${[nums.join(", "), pending ? `รอระบุเลข ${pending}` : ""].filter(Boolean).join(" + ")}`;
    });
  };
  const parts = [
    ...group(r.cores, (c) => `${c.segment.nodeA} → ${c.segment.nodeB}`, (c) => c.coreNumber, "core"),
    ...group(r.ports, (p) => `${p.device.name} · ${p.device.site.name}`, (p) => p.portNo, "port"),
  ];
  return parts.length ? parts.join(" · ") : undefined;
}

/** ใบจองที่ core/port ถูกปล่อยแล้ว: หาจาก audit log (ฟิลด์ reservationId ของ CoreAssignment/BandwidthPort ที่เคยตั้งเป็นใบนี้) แล้วอ่านเลขจากรายการนั้นตามปัจจุบัน */
async function releasedDetails(reservationIds: string[]): Promise<Map<string, string>> {
  const logs = await db.auditLog.findMany({
    where: { entity: { in: ["CoreAssignment", "BandwidthPort"] }, field: "reservationId", OR: reservationIds.map((id) => ({ newValue: { equals: id } })) },
    select: { entity: true, entityId: true, newValue: true },
  });
  const coreIds = [...new Set(logs.filter((l) => l.entity === "CoreAssignment").map((l) => l.entityId))];
  const portIds = [...new Set(logs.filter((l) => l.entity === "BandwidthPort").map((l) => l.entityId))];
  const [cores, ports] = await Promise.all([
    coreIds.length ? db.coreAssignment.findMany({ where: { id: { in: coreIds } }, select: { id: true, coreNumber: true, segment: { select: { nodeA: true, nodeB: true } } } }) : [],
    portIds.length ? db.bandwidthPort.findMany({ where: { id: { in: portIds } }, select: { id: true, portNo: true, device: { select: { name: true, site: { select: { name: true } } } } } }) : [],
  ]);
  const coreOf = new Map(cores.map((c) => [c.id, c]));
  const portOf = new Map(ports.map((c) => [c.id, c]));
  const out = new Map<string, string>();
  for (const rid of reservationIds) {
    const mine = logs.filter((l) => l.newValue === rid);
    const d = reservationDetail({
      cores: [...new Set(mine.filter((l) => l.entity === "CoreAssignment").map((l) => l.entityId))].flatMap((id) => coreOf.get(id) ?? []),
      ports: [...new Set(mine.filter((l) => l.entity === "BandwidthPort").map((l) => l.entityId))].flatMap((id) => portOf.get(id) ?? []),
    });
    if (d) out.set(rid, d);
  }
  return out;
}

async function buildViews(rows: NotifRow[], now: Date): Promise<NotifView[]> {
  const ids = (key: string) => [...new Set(rows.map((r) => str(r.payload[key])).filter((x): x is string => !!x))];
  const [segments, devices, customers, contracts, lines, reservations] = await Promise.all([
    ids("segmentId").length ? db.fiberSegment.findMany({ where: { id: { in: ids("segmentId") } }, select: { id: true, nodeA: true, nodeB: true } }) : [],
    ids("deviceId").length ? db.bandwidthDevice.findMany({ where: { id: { in: ids("deviceId") } }, select: { id: true, name: true, siteId: true, site: { select: { name: true } } } }) : [],
    ids("customerId").length ? db.customer.findMany({ where: { id: { in: ids("customerId") } }, select: { id: true, companyName: true } }) : [],
    ids("contractId").length ? db.contract.findMany({ where: { id: { in: ids("contractId") } }, select: { id: true, contractNo: true, customer: { select: { companyName: true } } } }) : [],
    ids("lineItemId").length
      ? db.serviceLineItem.findMany({
          where: { id: { in: ids("lineItemId") } },
          select: { id: true, phase: { select: { revision: { select: { contract: { select: { contractNo: true, customer: { select: { companyName: true } } } } } } } } },
        })
      : [],
    ids("reservationId").length ? db.reservation.findMany({
          where: { id: { in: ids("reservationId") } },
          select: {
            id: true,
            status: true,
            noContract: true,
            contract: { select: { contractNo: true } },
            cores: { select: { coreNumber: true, segment: { select: { nodeA: true, nodeB: true } } } },
            ports: { select: { portNo: true, device: { select: { name: true, site: { select: { name: true } } } } } },
          },
        }) : [],
  ]);
  const segMap = new Map(segments.map((s) => [s.id, `${s.nodeA} → ${s.nodeB}`]));
  const devMap = new Map(devices.map((d) => [d.id, d]));
  const custMap = new Map(customers.map((c) => [c.id, c.companyName]));
  const conMap = new Map(contracts.map((c) => [c.id, c.customer.companyName]));
  const conNoMap = new Map(contracts.map((c) => [c.id, c.contractNo]));
  const lineMap = new Map(lines.map((l) => [l.id, l.phase.revision.contract.customer.companyName]));
  const lineNoMap = new Map(lines.map((l) => [l.id, l.phase.revision.contract.contractNo]));
  const resMap = new Map(reservations.map((r) => [r.id, r]));
  // ใบจองที่ยกเลิก/ปล่อยแล้วไม่มี core/port ผูกอยู่ → ย้อนดูจากประวัติ (audit) ว่าเคยจองรายการไหน
  const detailMap = new Map(reservations.map((r) => [r.id, reservationDetail(r)]));
  const gone = reservations.filter((r) => !detailMap.get(r.id));
  if (gone.length) for (const [id, d] of await releasedDetails(gone.map((r) => r.id))) detailMap.set(id, d);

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
    const contractNo = (str(p.contractId) && conNoMap.get(String(p.contractId))) || (str(p.lineItemId) && lineNoMap.get(String(p.lineItemId))) || (str(p.reservationId) && resMap.get(String(p.reservationId))?.contract?.contractNo) || undefined;
    const detail = (str(p.reservationId) && detailMap.get(String(p.reservationId))) || undefined;
    // บรรทัดเล็ก: เปลี่ยนเป็นอะไร · ที่หน้าไหน · เมื่อไหร่ (ส่วนของใคร อยู่ใน who แสดงตัวหนา)
    const subject = [str(p.change), pageLabelOf(href), `${formatDateTimeBE(r.createdAt)} น.`, route && !detail ? route : undefined, device ? `${device.name} · ${device.site.name}` : undefined]
      .filter(Boolean)
      .join(" · ");
    const who = { company: company || legacy?.subject || str(p.subject), contractNo, detail };

    const label = CATEGORY_ACTION[r.category];
    let actionDone: boolean | undefined;
    if (label) {
      const res = str(p.reservationId) ? resMap.get(String(p.reservationId)) : undefined;
      // ทำเสร็จแล้ว = ใบจองไม่อยู่ในสถานะที่รอการจัดการนี้ (ยืนยันแล้ว/ผูกสัญญาแล้ว/ยกเลิก/ถูกลบ)
      actionDone = r.category === "TO_CONFIRM" ? res?.status !== "OPEN" : !(res?.status === "CONFIRMED" && !res.noContract);
    }
    // รวมได้: หมวด+ผู้ทำ+วัน+บริษัท/เส้นทาง/อุปกรณ์+ประเภทข่าว เดียวกัน · รายการที่มีปุ่มจัดการ (ผูกสัญญา/ยืนยันจอง) รวมเฉพาะข้อความเหมือนกันเป๊ะ เพราะต้องกดทีละใบ
    const mergeKey = [r.category, r.type, str(p.actor), formatNotifDateTh(r.createdAt, now), company, route, device?.id, href, label ? `${legacy?.text ?? raw}|${str(p.reservationId)}` : ""].join("§");
    return {
      id: r.id,
      ids: [r.id],
      mergeKey,
      category: r.category,
      text: legacy?.text ?? raw,
      subject,
      who: who.company || who.contractNo || who.detail ? who : undefined,
      dateLabel: formatNotifDateTh(r.createdAt, now),
      unread: r.unread,
      href,
      actionLabel: label,
      actionDone,
    };
  });
}
