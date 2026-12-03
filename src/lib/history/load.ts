import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTimeBE, formatRelativeTh } from "@/lib/format";
import { describeAudit, type CoreBatch, type PageKey, type Rec } from "@/lib/dashboard/audit-text";
import { ROLE_UNIT } from "@/lib/dashboard/format";
import type { HistoryItem, IconKey, Tone } from "@/lib/dashboard/types";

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
      select: { id: true, coreNumber: true, segmentId: true, segment: { select: { nodeA: true, nodeB: true } } },
    }),
    db.customer.findMany({ where: { id: { in: idsOf("Customer") } }, select: { id: true, companyName: true } }),
    db.contract.findMany({ where: { id: { in: idsOf("Contract") } }, select: { id: true, contractNo: true } }),
    db.bandwidthPort.findMany({ where: { id: { in: idsOf("BandwidthPort") } }, select: { id: true, portNo: true, device: { select: { name: true } } } }),
  ]);
  const records = new Map<string, Rec>([
    ...segRecs.map((r) => [r.id, r] as [string, Rec]),
    ...coreRecs.map((r) => [r.id, { coreNumber: r.coreNumber, segmentId: r.segmentId, nodeA: r.segment.nodeA, nodeB: r.segment.nodeB }] as [string, Rec]),
    ...custRecs.map((r) => [r.id, r] as [string, Rec]),
    ...contractRecs.map((r) => [r.id, r] as [string, Rec]),
    ...portRecs.map((r) => [r.id, { portNo: r.portNo, deviceName: r.device.name }] as [string, Rec]),
  ]);

  // core หลายแกนที่กดบันทึกพร้อมกัน = แถวจาก transaction เดียวกัน (at เท่ากัน) ของเส้นทางเดียวกัน และการแก้แบบเดียวกัน → รวมเป็นรายการเดียว
  const asRec = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : null);
  const batches: (typeof audits)[] = [];
  const open = new Map<string, (typeof audits)[number][]>();
  for (const a of audits) {
    if (a.entity !== "CoreAssignment") {
      batches.push([a]);
      continue;
    }
    const seg = asRec(a.newValue)?.segmentId ?? asRec(a.oldValue)?.segmentId ?? records.get(a.entityId)?.segmentId;
    const change = a.field ? `${a.field}:${JSON.stringify(a.oldValue)}>${JSON.stringify(a.newValue)}` : `create:${JSON.stringify(asRec(a.newValue)?.status ?? null)}`;
    // เทียบถึงวินาที: แถวของการบันทึกเดียวกันอาจมี at ต่างกันเป็นมิลลิวินาที
    const key = [a.actor, Math.floor(a.at.getTime() / 1000), String(seg), change].join("|");
    const hit = open.get(key);
    if (hit) hit.push(a);
    else {
      const batch = [a];
      batches.push(batch);
      open.set(key, batch);
    }
  }

  return batches.map((batch): HistoryEntry => {
    const a = batch[0];
    const coreBatch: CoreBatch | undefined =
      batch.length > 1
        ? {
            count: batch.length,
            cores: batch
              .map((x) => (asRec(x.newValue) ?? asRec(x.oldValue) ?? records.get(x.entityId))?.coreNumber)
              .filter((n): n is number => typeof n === "number")
              .sort((x, y) => x - y),
          }
        : undefined;
    const t = describeAudit(a, names, records, coreBatch);
    const { tone } = PAGE_STYLE[t.pageKey];
    const unit = ROLE_UNIT[a.role] ?? a.role;
    const relative = formatRelativeTh(a.at, now);
    const when = `${formatDateTimeBE(a.at)} น.`;
    const id = String(a.id);
    return {
      item: { id, actor: a.actor, unit, action: t.action, what: t.what, page: t.page, tone, relative, when, diff: t.change },
    };
  });
}
