import "server-only";
import type { CableType, ContractStatus, CoreStatus, ServiceType } from "@/generated/prisma/enums";
import { fromDbDate } from "@/lib/billing";
import { db } from "@/lib/db";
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

export type CoreCell = {
  number: number;
  status: CoreStatus;
  /** สัญญาที่ใช้ core นี้ (ถ้าผูกกับรายการบริการ) */
  holder: Holder | null;
  lastLoss: { measuredAt: string; lossDb: string } | null;
};

/** core ของรายการบริการ 1 รายการบนช่วงสายนี้: เลขที่ระบุแล้ว + จำนวนที่ยังรอระบุ */
export type LineCores = Holder & { serviceType: ServiceType; numbers: number[]; pending: number };

export type ContractUse = {
  contractId: string;
  contractNo: string;
  companyName: string;
  status: ContractStatus;
  revisionNo: number;
  numbers: number[];
  pending: number;
  /** บริษัทที่ใช้ร่วมในรายการของช่วงสายนี้ */
  sharedWith: string[];
};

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
  loss: LossRow[];
  /** จำนวนรายการบริการในสัญญา (ทุกฉบับแก้ไข) ที่อ้างช่วงสายนี้ — มากกว่า 0 ลบช่วงสายไม่ได้ */
  lineItemCount: number;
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
          lossRecords: { orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }], select: { id: true, measuredAt: true, lossDb: true } },
        },
      },
      lineItems: { select: { phase: { select: { revision: contractOfLine } }, sharePartners: { select: { customer: { select: { companyName: true } } } } } },
    },
  });
  if (!s) return null;

  const contracts = new Map<string, ContractUse>();
  const contractUse = (rev: { revisionNo: number; contract: { id: string; contractNo: string; status: ContractStatus; customer: { companyName: string } } }) => {
    const k = rev.contract;
    const row = contracts.get(k.id) ?? { contractId: k.id, contractNo: k.contractNo, companyName: k.customer.companyName, status: k.status, revisionNo: rev.revisionNo, numbers: [], pending: 0, sharedWith: [] };
    row.revisionNo = Math.max(row.revisionNo, rev.revisionNo);
    contracts.set(k.id, row);
    return row;
  };

  // สัญญาที่ใช้ช่วงสายนี้ตามฉบับแก้ไขล่าสุด
  for (const li of s.lineItems) {
    const rev = li.phase.revision;
    if (rev.contract.revisions[0]?.id !== rev.id) continue;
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
      status: a.status,
      holder,
      lastLoss: last ? { measuredAt: fromDbDate(last.measuredAt), lossDb: last.lossDb.toString() } : null,
    });
    for (const l of a.lossRecords) loss.push({ id: l.id, coreNumber: a.coreNumber, measuredAt: fromDbDate(l.measuredAt), lossDb: l.lossDb.toString() });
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
    // core ที่ไม่มีแถวในฐานข้อมูล (ข้อมูลไม่ครบ) แสดงเป็นว่าง
    cells: Array.from({ length: s.totalCores }, (_, i) => cells.get(i + 1) ?? { number: i + 1, status: "FREE" as const, holder: null, lastLoss: null }),
    lines: [...lines.values()].map((l) => ({ ...l, numbers: l.numbers.sort((a, b) => a - b) })).sort((a, b) => byThai(a.contractNo, b.contractNo)),
    contracts: [...contracts.values()].map((c) => ({ ...c, numbers: c.numbers.sort((a, b) => a - b), sharedWith: c.sharedWith.sort(byThai) })).sort((a, b) => byThai(a.contractNo, b.contractNo)),
    loss: loss.sort((a, b) => b.measuredAt.localeCompare(a.measuredAt) || a.coreNumber - b.coreNumber),
    lineItemCount: s.lineItems.length,
  };
}

export type SegmentFormOptions = {
  regions: (RegionRef & { id: string })[];
  /** จังหวัดเรียงตามชื่อ พร้อมกฎเขต (ราชบุรี/บ้านโป่ง → กฟก.3) */
  provinces: ProvinceRule[];
};

export async function loadProvinceRules(client: Pick<typeof db, "province"> = db): Promise<ProvinceRule[]> {
  const rows = await client.province.findMany({ select: { name: true, defaultRegionId: true, districtOverrides: { select: { district: true, regionId: true } } } });
  return rows.map((p) => ({ name: p.name, defaultRegionId: p.defaultRegionId, overrides: p.districtOverrides })).sort((a, b) => byThai(a.name, b.name));
}

/** ตัวเลือกเขต/จังหวัดสำหรับฟอร์มช่วงสาย */
export async function loadSegmentFormOptions(): Promise<SegmentFormOptions> {
  const [regions, provinces] = await Promise.all([db.region.findMany({ orderBy: { sortOrder: "asc" } }), loadProvinceRules()]);
  return { regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })), provinces };
}
