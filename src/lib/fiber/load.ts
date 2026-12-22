import "server-only";
import type { CableType, ContractStatus, CoreStatus, ServiceType } from "@/generated/prisma/enums";
import { fromDbDate } from "@/lib/billing";
import { db } from "@/lib/db";
import { reservationsOfSegment, type ReservationRow } from "@/lib/reservations/load";
import { countCores, filterSegments, type CoreCounts, type FiberQuery, type ProvinceRule, type RegionRef, type SegmentListItem } from "./compute";

export type { FiberQuery, SegmentListItem };

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });

/** สัญญาของรายการบริการ + id ของฉบับแก้ไขล่าสุด (ใช้ตัดรายการของฉบับเก่าออก) */
const contractOfLine = {
  select: {
    id: true,
    revisionNo: true,
    contract: {
      select: {
        id: true,
        contractNo: true,
        status: true,
        customer: { select: { companyName: true } },
        revisions: { orderBy: { revisionNo: "desc" as const }, take: 1, select: { id: true } },
      },
    },
  },
};

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export async function listSegments(query: FiberQuery): Promise<{ items: SegmentListItem[]; total: number }> {
  const rows = await db.fiberSegment.findMany({
    where: { deletedAt: null },
    include: {
      region: true,
      coreAssignments: { select: { coreNumber: true, status: true } },
      lineItems: { select: { phase: { select: { revision: contractOfLine } } } },
    },
  });

  const items = rows
    .map((s): SegmentListItem => {
      const contractNos = new Set<string>();
      const companies = new Set<string>();
      for (const li of s.lineItems) {
        const rev = li.phase.revision;
        if (rev.contract.revisions[0]?.id !== rev.id) continue;
        contractNos.add(rev.contract.contractNo);
        companies.add(rev.contract.customer.companyName);
      }
      return {
        id: s.id,
        nodeA: s.nodeA,
        nodeB: s.nodeB,
        cableType: s.cableType,
        fiberStandard: s.fiberStandard,
        distanceKm: s.distanceKm.toString(),
        region: s.region ? regionRef(s.region) : null,
        province: s.province,
        district: s.district,
        cores: countCores(s.totalCores, s.coreAssignments),
        contractNos: [...contractNos].sort(byThai),
        companies: [...companies].sort(byThai),
      };
    })
    .sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || byThai(a.nodeA, b.nodeA) || byThai(a.nodeB, b.nodeB));

  return { items: filterSegments(items, query), total: items.length };
}

export type Holder = { lineItemId: string; contractId: string; contractNo: string; companyName: string };

/** usedSince = วันที่บริษัทเริ่มใช้งานที่บันทึก (observed); connectedAt = วันที่เชื่อมต่อจริง (ใบที่ผ่านการจอง→เชื่อมต่อ) */
export type CoreReservation = { id: string; orgName: string; requesterName: string; phone: string | null; reason: string; confirmedAt: Date | null; confirmedBy: string | null; observed: boolean; usedSince: Date | null; connectedAt: Date | null };

/** select ของการจองที่แสดงใน CoreCell (ใช้ร่วมกับ contracts/load-cores) */
export const coreReservationSelect = { select: { id: true, orgName: true, requesterName: true, phone: true, reason: true, confirmedAt: true, confirmedBy: true, observed: true, usedSince: true, connectedAt: true } } as const;

/** ช่อง core ที่ไม่มีแถวในฐานข้อมูล (ข้อมูลไม่ครบ) แสดงเป็นว่าง */
export const emptyCoreCell = (number: number): CoreCell => ({ number, id: null, status: "FREE", holder: null, lastLoss: null, statusReason: null, usedBy: null, usedSince: null, statusAt: null, statusBy: null, reservation: null });

export type CoreCell = {
  number: number;
  /** id ของ CoreAssignment; null = core ไม่มีแถวในฐานข้อมูล */
  id: string | null;
  status: CoreStatus;
  /** สัญญาที่ใช้ core นี้ (ถ้าผูกกับรายการบริการ) */
  holder: Holder | null;
  lastLoss: { measuredAt: string; lossDb: string } | null;
  /** เหตุผลของสถานะที่ กบท. ตั้งเอง */
  statusReason: string | null;
  /** ผู้ใช้ core เมื่อ กฟภ.ใช้เอง */
  usedBy: string | null;
  /** วันที่ กฟภ. เริ่มใช้งาน core นี้ (สถานะ กฟภ.ใช้เอง) */
  usedSince: Date | null;
  /** ตั้งสถานะ (กฟภ.ใช้เอง/ชำรุด) เมื่อไหร่ โดยใคร — จากรายการล่าสุดใน audit log (ว่างถ้าไม่ใช่สองสถานะนี้/ไม่มีประวัติ) */
  statusAt: Date | null;
  statusBy: string | null;
  /** การจองของ core นี้ (มี reservationId — รวม core ที่ผูกสัญญาแล้วแต่คงการจองไว้เป็นประวัติ) */
  reservation: CoreReservation | null;
};

/** core ของรายการบริการ 1 รายการบนเส้นทางนี้: เลขที่ระบุแล้ว + จำนวนที่ยังรอระบุ */
export type LineCores = Holder & { serviceType: ServiceType; numbers: number[]; pending: number };

export type ContractUse = {
  contractId: string;
  contractNo: string;
  companyName: string;
  status: ContractStatus;
  revisionNo: number;
  numbers: number[];
  pending: number;
  /** บริษัทที่ใช้ร่วมในรายการของเส้นทางนี้ */
  sharedWith: string[];
};

export type SegmentFile = { id: string; title: string | null; fileName: string; mimeType: string | null; sizeBytes: number | null; uploadedAt: Date };

/** ผลทดสอบ OTDR 1 ครั้ง = ไฟล์ + วันที่ทดสอบ + ค่า Loss ราย core ที่บันทึกพร้อมไฟล์ */
export type OtdrTest = { documentId: string; fileName: string; mimeType: string | null; measuredAt: string | null; uploadedAt: Date; losses: { coreNumber: number; lossDb: string }[] };

/** ค่า Loss ที่บันทึกโดยไม่มีไฟล์ (ข้อมูลเดิม) */
export type LossRow = { id: string; coreNumber: number; measuredAt: string; lossDb: string };

export type SegmentDetail = {
  id: string;
  nodeA: string;
  nodeB: string;
  cableType: CableType | null;
  fiberStandard: string | null;
  totalCores: number;
  distanceKm: string;
  region: RegionRef | null;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  counts: CoreCounts;
  cells: CoreCell[];
  lines: LineCores[];
  contracts: ContractUse[];
  /** ไฟล์เอกสาร/รูปที่เกี่ยวข้อง (ไม่รวมผล OTDR) */
  files: SegmentFile[];
  otdr: OtdrTest[];
  loss: LossRow[];
  /** จำนวนรายการบริการในสัญญา (ทุกฉบับแก้ไข) ที่อ้างเส้นทางนี้ — มากกว่า 0 ลบแล้วจะซ่อนไว้เป็นประวัติแทนการลบจริง */
  lineItemCount: number;
  /** ลบแล้ว (ซ่อน) — แสดงเป็นประวัติของสัญญาเดิมเท่านั้น */
  deletedAt: Date | null;
  /** สิ่งที่ต้องจัดการก่อนลบ: สัญญาที่ใช้งานอยู่ (ฉบับล่าสุด) ที่ยังใช้เส้นทาง + core ที่ กบท. ตั้งสถานะไว้ */
  deleteBlockers: { contracts: { contractId: string; contractNo: string; companyName: string }[]; cores: number[] };
  /** การจองที่มี core ในเส้นทางนี้ (ทุกสถานะ ใหม่ก่อน) */
  reservations: ReservationRow[];
};

export async function getSegment(id: string): Promise<SegmentDetail | null> {
  const s = await db.fiberSegment.findUnique({
    where: { id },
    include: {
      region: true,
      coreAssignments: {
        orderBy: { coreNumber: "asc" },
        include: {
          serviceLineItem: { select: { id: true, serviceType: true, phase: { select: { revision: contractOfLine } } } },
          lossRecords: { orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }], select: { id: true, measuredAt: true, lossDb: true, documentId: true } },
          reservation: coreReservationSelect,
        },
      },
      documents: {
        orderBy: [{ measuredAt: "desc" }, { uploadedAt: "desc" }],
        include: { lossRecords: { select: { lossDb: true, coreAssignment: { select: { coreNumber: true } } } } },
      },
      lineItems: { select: { phase: { select: { revision: contractOfLine } }, sharePartners: { select: { customer: { select: { companyName: true } } } } } },
    },
  });
  if (!s) return null;
  const reservations = await reservationsOfSegment(id);

  // ใครตั้งสถานะ กฟภ.ใช้เอง/ชำรุด เมื่อไหร่ — รายการล่าสุดใน audit log ของ core นั้น (เรียงทีละ query: pg เตือนเมื่อยิงซ้อนบน client เดียว)
  const markedIds = s.coreAssignments.filter((a) => !a.serviceLineItemId && (a.status === "PEA_INTERNAL" || a.status === "FAULTY")).map((a) => a.id);
  const marks = new Map<string, { at: Date; actor: string }>();
  if (markedIds.length) {
    const logs = await db.auditLog.findMany({ where: { entity: "CoreAssignment", entityId: { in: markedIds } }, orderBy: { at: "desc" }, select: { entityId: true, actor: true, at: true } });
    for (const l of logs) if (!marks.has(l.entityId)) marks.set(l.entityId, { at: l.at, actor: l.actor });
  }

  const contracts = new Map<string, ContractUse>();
  const contractUse = (rev: { revisionNo: number; contract: { id: string; contractNo: string; status: ContractStatus; customer: { companyName: string } } }) => {
    const k = rev.contract;
    const row = contracts.get(k.id) ?? { contractId: k.id, contractNo: k.contractNo, companyName: k.customer.companyName, status: k.status, revisionNo: rev.revisionNo, numbers: [], pending: 0, sharedWith: [] };
    row.revisionNo = Math.max(row.revisionNo, rev.revisionNo);
    contracts.set(k.id, row);
    return row;
  };

  // สัญญาที่ใช้เส้นทางนี้ตามฉบับแก้ไขล่าสุด
  const activeIds = new Set<string>();
  for (const li of s.lineItems) {
    const rev = li.phase.revision;
    if (rev.contract.revisions[0]?.id !== rev.id) continue;
    if (rev.contract.status === "ACTIVE") activeIds.add(rev.contract.id);
    const row = contractUse(rev);
    for (const p of li.sharePartners) if (!row.sharedWith.includes(p.customer.companyName)) row.sharedWith.push(p.customer.companyName);
  }

  const cells = new Map<number, CoreCell>();
  const lines = new Map<string, LineCores>();
  const loss: LossRow[] = [];
  for (const a of s.coreAssignments) {
    const li = a.serviceLineItem;
    const rev = li?.phase.revision;
    const holder: Holder | null = li && rev ? { lineItemId: li.id, contractId: rev.contract.id, contractNo: rev.contract.contractNo, companyName: rev.contract.customer.companyName } : null;
    if (li && rev && holder) {
      const line = lines.get(li.id) ?? { ...holder, serviceType: li.serviceType, numbers: [], pending: 0 };
      const use = contractUse(rev);
      if (a.coreNumber == null) {
        line.pending++;
        use.pending++;
      } else {
        line.numbers.push(a.coreNumber);
        use.numbers.push(a.coreNumber);
      }
      lines.set(li.id, line);
    }
    if (a.coreNumber == null) continue;
    const last = a.lossRecords[0];
    cells.set(a.coreNumber, {
      number: a.coreNumber,
      id: a.id,
      status: a.status,
      holder,
      lastLoss: last ? { measuredAt: fromDbDate(last.measuredAt), lossDb: last.lossDb.toString() } : null,
      statusReason: a.statusReason,
      usedBy: a.usedBy,
      usedSince: a.usedSince,
      statusAt: marks.get(a.id)?.at ?? null,
      statusBy: marks.get(a.id)?.actor ?? null,
      reservation: a.reservation,
    });
    for (const l of a.lossRecords) if (!l.documentId) loss.push({ id: l.id, coreNumber: a.coreNumber, measuredAt: fromDbDate(l.measuredAt), lossDb: l.lossDb.toString() });
  }

  return {
    id: s.id,
    nodeA: s.nodeA,
    nodeB: s.nodeB,
    cableType: s.cableType,
    fiberStandard: s.fiberStandard,
    totalCores: s.totalCores,
    distanceKm: s.distanceKm.toString(),
    region: s.region ? regionRef(s.region) : null,
    regionId: s.regionId,
    province: s.province,
    district: s.district,
    note: s.note,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    counts: countCores(s.totalCores, s.coreAssignments),
    cells: Array.from({ length: s.totalCores }, (_, i) => cells.get(i + 1) ?? emptyCoreCell(i + 1)),
    lines: [...lines.values()].map((l) => ({ ...l, numbers: l.numbers.sort((a, b) => a - b) })).sort((a, b) => byThai(a.contractNo, b.contractNo)),
    contracts: [...contracts.values()].map((c) => ({ ...c, numbers: c.numbers.sort((a, b) => a - b), sharedWith: c.sharedWith.sort(byThai) })).sort((a, b) => byThai(a.contractNo, b.contractNo)),
    files: s.documents
      .filter((d) => d.kind !== "OTDR_RESULT")
      .map((d) => ({ id: d.id, title: d.title, fileName: d.fileName, mimeType: d.mimeType, sizeBytes: d.sizeBytes, uploadedAt: d.uploadedAt }))
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime()),
    otdr: s.documents
      .filter((d) => d.kind === "OTDR_RESULT")
      .map((d) => ({
        documentId: d.id,
        fileName: d.fileName,
        mimeType: d.mimeType,
        measuredAt: d.measuredAt ? fromDbDate(d.measuredAt) : null,
        uploadedAt: d.uploadedAt,
        losses: d.lossRecords.flatMap((l) => (l.coreAssignment.coreNumber == null ? [] : [{ coreNumber: l.coreAssignment.coreNumber, lossDb: l.lossDb.toString() }])).sort((a, b) => a.coreNumber - b.coreNumber),
      })),
    loss: loss.sort((a, b) => b.measuredAt.localeCompare(a.measuredAt) || a.coreNumber - b.coreNumber),
    lineItemCount: s.lineItems.length,
    deletedAt: s.deletedAt,
    deleteBlockers: {
      contracts: [...contracts.values()].filter((c) => activeIds.has(c.contractId)).map(({ contractId, contractNo, companyName }) => ({ contractId, contractNo, companyName })).sort((a, b) => byThai(a.contractNo, b.contractNo)),
      cores: [...cells.values()].filter((c) => !c.holder && c.status !== "FREE").map((c) => c.number).sort((a, b) => a - b),
    },
    reservations,
  };
}

export type SegmentFormOptions = {
  regions: (RegionRef & { id: string })[];
  /** จังหวัดเรียงตามชื่อ พร้อมกฎเขตรายอำเภอ (ถ้ามี) */
  provinces: ProvinceRule[];
};

export async function loadProvinceRules(client: Pick<typeof db, "province"> = db): Promise<ProvinceRule[]> {
  const rows = await client.province.findMany({ select: { name: true, defaultRegionId: true, districtOverrides: { select: { district: true, regionId: true } } } });
  return rows.map((p) => ({ name: p.name, defaultRegionId: p.defaultRegionId, overrides: p.districtOverrides })).sort((a, b) => byThai(a.name, b.name));
}

/** ตัวเลือกเขต/จังหวัดสำหรับฟอร์มเส้นทาง */
export async function loadSegmentFormOptions(): Promise<SegmentFormOptions> {
  const [regions, provinces] = await Promise.all([db.region.findMany({ orderBy: { sortOrder: "asc" } }), loadProvinceRules()]);
  return { regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })), provinces };
}
