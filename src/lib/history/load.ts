import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTimeBE, formatRelativeTh } from "@/lib/format";
import { describeAudit, type PageKey, type Rec } from "@/lib/dashboard/audit-text";
import { ROLE_UNIT } from "@/lib/dashboard/format";
import type { DetailPanel, HistoryItem, IconKey, Tone } from "@/lib/dashboard/types";

/** ไอคอน + สีประจำหน้า สำหรับรายการประวัติ (สีมาจาก token ของระบบ) */
export const PAGE_STYLE: Record<PageKey, { icon: IconKey; tone: Tone }> = {
  customers: { icon: "users", tone: "opgw" },
  contracts: { icon: "doc", tone: "navy" },
  fiber: { icon: "core", tone: "wl" },
  sites: { icon: "org", tone: "site" },
  bandwidth: { icon: "wave", tone: "gold" },
  ducts: { icon: "duct", tone: "duct" },
  reservations: { icon: "cal", tone: "wl" },
  documents: { icon: "upload", tone: "muted" },
  rates: { icon: "coin", tone: "gold" },
  system: { icon: "edit", tone: "muted" },
};

export type HistoryEntry = {
  /** แถวประวัติ (ใช้กับ HistoryList / HistoryCard) */
  item: HistoryItem;
  /** แผงรายละเอียดของรายการนี้ (ใช้ใน Dashboard) */
  panel: DetailPanel;
  /** การ์ดหน้าแรก: ไอคอน/สีตามหน้า + 2 บรรทัด */
  card: { title: string; meta: string; icon: IconKey; tone: Tone };
};

/**
 * ประวัติการแก้ไข (AuditLog) ที่ตรงเงื่อนไข ใหม่สุดก่อน → แปลงเป็นข้อความภาษาไทย (ใคร ทำอะไร กับอะไร ที่หน้าไหน เมื่อไหร่ ค่าเดิม→ใหม่)
 * ใช้ร่วมกันทุกหน้า — หน้าละเรื่องส่งเฉพาะ `where` ของตัวเอง เช่น core ของเส้นทางนี้:
 *   loadHistory({ OR: [{ entity: "CoreAssignment", entityId: { in: coreIds } }, { entity: "FiberSegment", entityId: segmentId }] }, 50)
 */
export async function loadHistory(where: Prisma.AuditLogWhereInput, take: number, now = new Date()): Promise<HistoryEntry[]> {
  const [audits, regions] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { at: "desc" }, take }),
    db.region.findMany({ select: { id: true, code: true, office: true, provinces: { select: { id: true, name: true } } } }),
  ]);
  const names = new Map<string, string>([
    ...regions.map((r) => [r.id, `${r.code} ${r.office}`] as [string, string]),
    ...regions.flatMap((r) => r.provinces.map((p) => [p.id, p.name] as [string, string])),
  ]);
  // ข้อมูลปัจจุบันของรายการที่บันทึกมีแค่ช่องเดียว (เช่น ลบเส้นทาง = deletedAt) → ใช้บอกชื่อเส้นทาง/core/บริษัท/สัญญา
  const idsOf = (entity: string) => [...new Set(audits.filter((a) => a.entity === entity).map((a) => a.entityId))];
  const [segRecs, coreRecs, custRecs, contractRecs, portRecs] = await Promise.all([
    db.fiberSegment.findMany({ where: { id: { in: idsOf("FiberSegment") } }, select: { id: true, nodeA: true, nodeB: true, totalCores: true } }),
    db.coreAssignment.findMany({
      where: { id: { in: idsOf("CoreAssignment") } },
      select: { id: true, coreNumber: true, segment: { select: { nodeA: true, nodeB: true } } },
    }),
    db.customer.findMany({ where: { id: { in: idsOf("Customer") } }, select: { id: true, companyName: true } }),
    db.contract.findMany({ where: { id: { in: idsOf("Contract") } }, select: { id: true, contractNo: true } }),
    db.bandwidthPort.findMany({ where: { id: { in: idsOf("BandwidthPort") } }, select: { id: true, portNo: true, device: { select: { name: true } } } }),
  ]);
  const records = new Map<string, Rec>([
    ...segRecs.map((r) => [r.id, r] as [string, Rec]),
    ...coreRecs.map((r) => [r.id, { coreNumber: r.coreNumber, nodeA: r.segment.nodeA, nodeB: r.segment.nodeB }] as [string, Rec]),
    ...custRecs.map((r) => [r.id, r] as [string, Rec]),
    ...contractRecs.map((r) => [r.id, r] as [string, Rec]),
    ...portRecs.map((r) => [r.id, { portNo: r.portNo, deviceName: r.device.name }] as [string, Rec]),
  ]);

  return audits.map((a): HistoryEntry => {
    const t = describeAudit(a, names, records);
    const { icon, tone } = PAGE_STYLE[t.pageKey];
    const unit = ROLE_UNIT[a.role] ?? a.role;
    const relative = formatRelativeTh(a.at, now);
    const when = `${formatDateTimeBE(a.at)} น.`;
    const id = String(a.id);
    return {
      item: { id, actor: a.actor, unit, action: t.action, what: t.what, page: t.page, tone, relative, when, diff: t.change },
      // การ์ดหน้าแรก: บรรทัดแรก = ใคร ทำอะไร กับอะไร · บรรทัดสอง = ที่หน้าไหน หน่วยงาน เมื่อไหร่
      card: { title: `${a.actor} ${t.title}`, meta: `${t.page} · ${unit} · ${relative}`, icon, tone },
      panel: {
        eyebrow: "ประวัติการแก้ไข",
        title: t.title,
        subtitle: `${when} (${relative})`,
        diff: t.change,
        kv: [
          { k: "ผู้ทำรายการ", v: t.who },
          { k: "วันที่และเวลา", v: when },
          { k: "หน้า", v: t.page },
          { k: "ส่วน", v: t.section },
          ...t.details,
          ...(a.reason ? [{ k: "เหตุผล", v: a.reason }] : []),
        ],
      },
    };
  });
}
