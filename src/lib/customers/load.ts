import "server-only";
import type { ContactRole, ContractStatus, CustomerGroup } from "@/generated/prisma/enums";
import { fromDbDate, sum } from "@/lib/billing";
import { db } from "@/lib/db";
import { currentMonthly, deriveStatus, filterCustomers, type CustomerListItem, type CustomerQuery, type DerivedStatus, type RegionRef } from "./compute";
import { findSharedContracts, type SharedContract } from "./delete";

export type { CustomerListItem, CustomerQuery, RegionRef };

export type ContractRow = {
  id: string;
  contractNo: string;
  status: ContractStatus;
  startDate: string | null;
  endDate: string | null;
  revisionNo: number;
  monthlyTotal: string | null;
};

export type SegmentRow = {
  id: string;
  nodeA: string;
  nodeB: string;
  cableType: string | null;
  distanceKm: string;
  totalCores: number;
  /** จำนวน core ที่สัญญาของบริษัทนี้ใช้ในช่วงสายนี้ (ตามรายการบริการ revision ล่าสุด) */
  cores: number;
  region: RegionRef | null;
  contractNos: string[];
};

export type CustomerDetail = {
  id: string;
  companyName: string;
  taxId: string | null;
  customerGroup: CustomerGroup | null;
  address: string | null;
  status: DerivedStatus;
  createdAt: Date;
  updatedAt: Date;
  contacts: { id: string; name: string; role: ContactRole; phone: string | null; email: string | null }[];
  contracts: ContractRow[];
  segments: SegmentRow[];
  /** เขต/จังหวัดที่กรอกเองในข้อมูลบริษัท ถ้าไม่ได้กรอก = ที่หาจากช่วงสาย Fiber ในสัญญา */
  regions: RegionRef[];
  provinces: string[];
  /** สัญญาของรายอื่นที่มีบริษัทนี้ในกลุ่มใช้ร่วม (เตือนก่อนลบ) */
  sharedIn: SharedContract[];
};

const todayIso = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);

/** ผู้ลงนาม/พยานไม่แสดงในหน้าบริษัท (เก็บไว้ในฐานข้อมูลสำหรับงานสัญญา) */
const COORDINATOR_ROLES = { role: { notIn: ["SIGNATORY", "WITNESS"] as ContactRole[] } };

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });

const latestRevisionInclude = {
  orderBy: { revisionNo: "desc" as const },
  take: 1,
  include: {
    phases: {
      include: {
        lineItems: {
          select: {
            quantity: true,
            quantityUnit: true,
            fiberSegment: { include: { region: true } },
          },
        },
      },
    },
  },
};

export async function loadRegions(): Promise<RegionRef[]> {
  const rs = await db.region.findMany({ orderBy: { sortOrder: "asc" } });
  return rs.map(regionRef);
}

export async function listCustomers(query: CustomerQuery, now: Date = new Date()): Promise<{ items: CustomerListItem[]; total: number }> {
  const today = todayIso(now);
  const rows = await db.customer.findMany({
    // ล่าสุดขึ้นก่อน (แก้ไขล่าสุด) — ชื่อบริษัทเรียงเป็นรอง
    orderBy: [{ updatedAt: "desc" }, { companyName: "asc" }],
    include: {
      regions: true,
      _count: { select: { contacts: { where: COORDINATOR_ROLES } } },
      contracts: { include: { regions: true, revisions: latestRevisionInclude } },
      ductBookings: { select: { route: { select: { region: true } } } },
    },
  });

  const items = rows.map((c): CustomerListItem => {
    const regions = new Map<string, RegionRef>();
    const monthly: string[] = [];
    let active = 0;
    for (const k of c.contracts) {
      for (const r of k.regions) regions.set(r.code, regionRef(r));
      const rev = k.revisions[0];
      for (const p of rev?.phases ?? [])
        for (const li of p.lineItems) if (li.fiberSegment?.region) regions.set(li.fiberSegment.region.code, regionRef(li.fiberSegment.region));
      if (k.status !== "ACTIVE") continue;
      active++;
      const m = rev ? currentMonthly(rev.phases, today) : null;
      if (m) monthly.push(m);
    }
    for (const b of c.ductBookings) {
      const r = b.route.region;
      if (r) regions.set(r.code, regionRef(r));
    }
    return {
      id: c.id,
      companyName: c.companyName,
      taxId: c.taxId,
      customerGroup: c.customerGroup,
      status: deriveStatus(c.contracts.map((k) => k.status)),
      contactCount: c._count.contacts,
      contractCount: c.contracts.length,
      activeContractCount: active,
      monthlyTotal: sum(monthly).toFixed(2),
      regions: c.regions.length ? c.regions.map(regionRef).sort((a, b) => a.index - b.index) : [...regions.values()].sort((a, b) => a.index - b.index),
    };
  });

  return { items: filterCustomers(items, query), total: items.length };
}

export async function getCustomer(id: string, now: Date = new Date()): Promise<CustomerDetail | null> {
  const today = todayIso(now);
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      regions: true,
      provinces: true,
      contacts: { where: COORDINATOR_ROLES, orderBy: [{ role: "asc" }, { name: "asc" }] },
      contracts: { orderBy: { contractNo: "asc" }, include: { revisions: latestRevisionInclude } },
    },
  });
  if (!c) return null;

  const segments = new Map<string, SegmentRow>();
  const regions = new Map<string, RegionRef>();
  const provinces = new Set<string>();
  const contracts: ContractRow[] = c.contracts.map((k) => {
    const rev = k.revisions[0];
    for (const p of rev?.phases ?? []) {
      // ระยะเดียวกันอาจมีช่วงสายซ้ำในหลายระยะ → นับ core ของระยะที่มากที่สุด
      const perPhase = new Map<string, number>();
      for (const li of p.lineItems) {
        const s = li.fiberSegment;
        if (!s) continue;
        const region = s.region ? regionRef(s.region) : null;
        if (region) regions.set(region.code, region);
        if (s.province) provinces.add(s.province);
        const row =
          segments.get(s.id) ??
          ({
            id: s.id,
            nodeA: s.nodeA,
            nodeB: s.nodeB,
            cableType: s.cableType,
            distanceKm: s.distanceKm.toString(),
            totalCores: s.totalCores,
            cores: 0,
            region,
            contractNos: [],
          } satisfies SegmentRow);
        if (!row.contractNos.includes(k.contractNo)) row.contractNos.push(k.contractNo);
        segments.set(s.id, row);
        if (li.quantityUnit === "CORE" && li.quantity) perPhase.set(s.id, (perPhase.get(s.id) ?? 0) + Number(li.quantity));
      }
      for (const [sid, n] of perPhase) {
        const row = segments.get(sid)!;
        row.cores = Math.max(row.cores, n);
      }
    }
    return {
      id: k.id,
      contractNo: k.contractNo,
      status: k.status,
      startDate: k.startDate ? fromDbDate(k.startDate) : null,
      endDate: k.endDate ? fromDbDate(k.endDate) : null,
      revisionNo: rev?.revisionNo ?? 0,
      monthlyTotal: rev ? currentMonthly(rev.phases, today) : null,
    };
  });

  return {
    id: c.id,
    companyName: c.companyName,
    taxId: c.taxId,
    customerGroup: c.customerGroup,
    address: c.address,
    status: deriveStatus(c.contracts.map((k) => k.status)),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    contacts: c.contacts.map((x) => ({ id: x.id, name: x.name, role: x.role, phone: x.phone, email: x.email })),
    contracts,
    segments: [...segments.values()].sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || a.nodeA.localeCompare(b.nodeA, "th")),
    regions: c.regions.length ? c.regions.map(regionRef).sort((a, b) => a.index - b.index) : [...regions.values()].sort((a, b) => a.index - b.index),
    provinces: c.provinces.length ? c.provinces.map((p) => p.name).sort((a, b) => a.localeCompare(b, "th")) : [...provinces].sort((a, b) => a.localeCompare(b, "th")),
    sharedIn: await findSharedContracts(db, c.id),
  };
}

export type LocationOptions = {
  regions: (RegionRef & { id: string })[];
  /** จังหวัดเรียงตามชื่อ พร้อมเขตปริยาย (จังหวัดที่บางอำเภออยู่คนละเขต → ผู้ใช้เปลี่ยนเขตเองได้) */
  provinces: { id: string; name: string; defaultRegionId: string; regionIds: string[] }[];
};

/** ตัวเลือกเขต/จังหวัดสำหรับฟอร์มบริษัท */
export async function loadLocationOptions(): Promise<LocationOptions> {
  const [regions, provinces] = await Promise.all([
    db.region.findMany({ orderBy: { sortOrder: "asc" } }),
    db.province.findMany({ select: { id: true, name: true, defaultRegionId: true, districtOverrides: { select: { regionId: true } } } }),
  ]);
  return {
    regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })),
    provinces: provinces
      .map((p) => ({ id: p.id, name: p.name, defaultRegionId: p.defaultRegionId, regionIds: [...new Set([p.defaultRegionId, ...p.districtOverrides.map((o) => o.regionId)])] }))
      .sort((a, b) => a.name.localeCompare(b.name, "th")),
  };
}
