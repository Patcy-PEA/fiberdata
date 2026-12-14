import "server-only";
import type { AssetOwnerType, ContractStatus } from "@/generated/prisma/enums";
import { D, fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { loadProvinceRules, type SegmentFormOptions } from "@/lib/fiber/load";
import { siteCustomerIds } from "./save";
import { pairKey, similarSites, siteKey } from "./validate";

/** สถานที่ที่แสดง/นับในหน้าสถานที่: ไม่ซ่อน และไม่ใช่ชื่อบริษัท (ขึ้นต้น "บริษัท" — ลูกค้าไม่ใช่สถานีไฟฟ้า) */
const LISTED = { deletedAt: null, NOT: { name: { startsWith: "บริษัท" } } } as const;

/** สถานที่ที่อาจซ้ำกัน (ชื่อต่างกันที่คำ/เลข) — ให้ผู้ใช้ตัดสินใจรวมเอง */
async function loadSimilarity() {
  const [sites, pairs] = await Promise.all([
    db.site.findMany({ where: LISTED, select: { id: true, name: true, nameKey: true, aliases: { select: { nameKey: true } } } }),
    db.siteDistinctPair.findMany({ select: { siteAId: true, siteBId: true } }),
  ]);
  const similar = similarSites(
    sites.map((x) => ({ id: x.id, name: x.name, keys: [x.nameKey, ...x.aliases.map((a) => a.nameKey)] })),
    new Set(pairs.map((p) => pairKey(p.siteAId, p.siteBId))),
  );
  return { similar, all: sites.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => byThai(a.name, b.name)) };
}

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });
const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** รายการบริการ SITE ของสถานที่ + สัญญา/ฉบับแก้ไข/ระยะ — ใช้เฉพาะฉบับแก้ไขล่าสุด ระยะที่มีผล ณ วันนี้ */
const lineOfSite = {
  select: {
    quantity: true,
    monthlyAmount: true,
    phase: {
      select: {
        id: true,
        revision: {
          select: {
            id: true,
            revisionNo: true,
            phases: { orderBy: { phaseNo: "asc" as const }, select: { id: true, effectiveStart: true, effectiveEnd: true } },
            contract: {
              select: {
                id: true,
                contractNo: true,
                status: true,
                customer: { select: { id: true, companyName: true } },
                revisions: { orderBy: { revisionNo: "desc" as const }, take: 1, select: { id: true } },
              },
            },
          },
        },
      },
    },
  },
};

type SiteLine = {
  quantity: { toString(): string } | null;
  monthlyAmount: { toString(): string };
  phase: {
    id: string;
    revision: {
      id: string;
      revisionNo: number;
      phases: { id: string; effectiveStart: Date | null; effectiveEnd: Date | null }[];
      contract: { id: string; contractNo: string; status: ContractStatus; customer: { id: string; companyName: string }; revisions: { id: string }[] };
    };
  };
};

export type SiteContract = {
  contractId: string;
  contractNo: string;
  revisionNo: number;
  status: ContractStatus;
  companyName: string;
  /** ฉบับแก้ไขล่าสุดของสัญญายังมีสถานที่นี้ — false = เคยใช้ในฉบับก่อน ๆ (ประวัติ) */
  current: boolean;
  /** จำนวนตู้ / ค่าบริการต่อเดือน ของระยะที่มีผลในฉบับล่าสุด (ประวัติ = 0) */
  cabinets: number;
  /** บาท (Decimal เป็น string) */
  monthly: string;
};

/**
 * สัญญาที่ใช้สถานที่: ฉบับแก้ไขล่าสุดนับตู้/ค่าบริการของระยะที่มีผล ณ วันนี้
 * สัญญาที่สถานที่อยู่แค่ในฉบับก่อน ๆ แสดงเป็นประวัติ (revisionNo = ฉบับสุดท้ายที่ใช้)
 */
function contractsOf(lines: SiteLine[], today: string): SiteContract[] {
  const rows = new Map<string, SiteContract>();
  for (const l of lines) {
    const rev = l.phase.revision;
    const k = rev.contract;
    const latest = k.revisions[0]?.id === rev.id;
    const row = rows.get(k.id) ?? { contractId: k.id, contractNo: k.contractNo, revisionNo: rev.revisionNo, status: k.status, companyName: k.customer.companyName, current: false, cabinets: 0, monthly: "0.00" };
    row.revisionNo = Math.max(row.revisionNo, rev.revisionNo);
    if (latest) {
      row.current = true;
      const phases = rev.phases.map((p) => ({ id: p.id, effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : "0000-01-01", effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : "9999-12-31" }));
      if (phases[effectivePhaseIndex(phases, today)]?.id === l.phase.id) {
        row.cabinets += Number(l.quantity ?? 0);
        row.monthly = D(row.monthly).plus(D(l.monthlyAmount.toString())).toFixed(2);
      }
    }
    rows.set(k.id, row);
  }
  const rank = (c: SiteContract) => (c.current ? 0 : 2) + (c.status === "ACTIVE" ? 0 : 1);
  return [...rows.values()].sort((a, b) => rank(a) - rank(b) || byThai(a.contractNo, b.contractNo));
}

// ───────────── รายการ ─────────────

export type SiteListItem = {
  id: string;
  name: string;
  region: RegionRef | null;
  province: string | null;
  contractNos: string[];
  /** สัญญาที่ฉบับล่าสุดยังใช้สถานที่นี้ */
  currentContracts: number;
  /** ตู้ที่เช่าในสัญญาที่ใช้งานอยู่ */
  cabinets: number;
  assets: number;
  /** ทรัพย์สินที่เป็นของ กฟภ. (ส่วนที่เหลือ = ของบริษัท/อื่น ๆ) */
  peaAssets: number;
  /** แก้ไขล่าสุด: ข้อมูลสถานที่ / ทรัพย์สิน / ไฟล์ */
  updatedAt: Date;
  /** จำนวนสถานที่อื่นที่อาจเป็นที่เดียวกัน */
  maybeDuplicates: number;
  /** มีสัญญา/ไฟล์/ทรัพย์สิน/อุปกรณ์อ้างถึง → ปุ่มนี้ซ่อน (ไม่ใช่ลบจริง) */
  keepsHistory: boolean;
};

export type SiteQuery = { q?: string; region?: string; province?: string };

export async function listSites(query: SiteQuery): Promise<{ items: SiteListItem[]; total: number; regions: RegionRef[]; provinces: string[] }> {
  const today = todayBangkok();
  const { similar } = await loadSimilarity();
  const rows = await db.site.findMany({
    where: LISTED,
    include: {
      region: true,
      _count: { select: { documents: true, bandwidthDevices: true, bandwidthRoutesFrom: true, bandwidthRoutesTo: true } },
      lineItems: lineOfSite,
      assets: { orderBy: { updatedAt: "desc" }, select: { updatedAt: true, ownerType: true } },
      documents: { orderBy: { uploadedAt: "desc" }, take: 1, select: { uploadedAt: true } },
    },
  });
  const all: SiteListItem[] = rows.map((s) => {
    const contracts = contractsOf(s.lineItems, today);
    const times = [s.updatedAt, s.assets[0]?.updatedAt, s.documents[0]?.uploadedAt].filter((d): d is Date => !!d);
    return {
      id: s.id,
      name: s.name,
      region: s.region ? regionRef(s.region) : null,
      province: s.province,
      contractNos: contracts.map((c) => c.contractNo),
      currentContracts: contracts.filter((c) => c.current).length,
      cabinets: contracts.filter((c) => c.status === "ACTIVE").reduce((n, c) => n + c.cabinets, 0),
      assets: s.assets.length,
      peaAssets: s.assets.filter((a) => a.ownerType === "PEA").length,
      updatedAt: new Date(Math.max(...times.map((d) => d.getTime()))),
      maybeDuplicates: similar.get(s.id)?.length ?? 0,
      keepsHistory: s.lineItems.length + s.assets.length + s._count.documents + s._count.bandwidthDevices + s._count.bandwidthRoutesFrom + s._count.bandwidthRoutesTo > 0,
    };
  });

  const q = query.q?.trim().toLowerCase();
  const items = all
    .filter((s) => !query.region || s.region?.code === query.region || (query.region === "NONE" && !s.region))
    .filter((s) => !query.province || s.province === query.province)
    .filter((s) => !q || [s.name, s.province ?? "", ...s.contractNos].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || byThai(a.name, b.name));

  const regions = [...new Map(all.flatMap((s) => (s.region ? [[s.region.code, s.region] as const] : []))).values()].sort((a, b) => a.index - b.index);
  const provinces = [...new Set(all.flatMap((s) => (s.province ? [s.province] : [])))].sort(byThai);
  return { items, total: all.length, regions, provinces };
}

// ───────────── รายละเอียด ─────────────

export type SiteFile = { id: string; title: string | null; fileName: string; mimeType: string | null; sizeBytes: number | null; uploadedAt: Date; uploadedBy: string };

export type SiteAssetRow = {
  id: string;
  name: string;
  detail: string | null;
  ownerType: AssetOwnerType;
  ownerCustomerId: string | null;
  /** ชื่อที่แสดง: กฟภ. / ชื่อบริษัท / ชื่อที่กรอกเอง */
  ownerLabel: string;
  /** กฟภ. = หน่วยงาน, อื่น ๆ = ชื่อที่กรอก (null เมื่อเป็นบริษัท) */
  ownerName: string | null;
  /** วันที่ติดตั้งอุปกรณ์ "YYYY-MM-DD" (ค.ศ.) */
  installedAt: string;
  createdAt: Date;
  createdBy: string;
  files: SiteFile[];
};

export type SiteDetail = {
  id: string;
  name: string;
  region: (RegionRef & { id: string }) | null;
  province: string | null;
  district: string | null;
  mapUrl: string | null;
  latitude: string | null;
  longitude: string | null;
  maintenanceNote: string | null;
  maintenanceUpdatedAt: Date | null;
  maintenanceUpdatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** ซ่อนแล้ว — ดูได้อย่างเดียว */
  deleted: boolean;
  /** มีสัญญา/ไฟล์/ทรัพย์สิน/อุปกรณ์อ้างถึง → ปุ่มนี้ซ่อน (ไม่ใช่ลบจริง) */
  keepsHistory: boolean;
  /** เหตุผลที่ซ่อนแทนลบ เช่น "เส้นทาง Bandwidth 1 เส้น" — ไว้บอกผู้ใช้ในกล่องยืนยัน */
  historyReasons: string[];
  contracts: SiteContract[];
  assets: SiteAssetRow[];
  maintenanceFiles: SiteFile[];
  /** ตัวเลือกเจ้าของทรัพย์สินแบบบริษัท */
  owners: { id: string; companyName: string; contractNos: string[] }[];
  /** ชื่ออื่นของสถานที่ (จากการรวม / เปลี่ยนชื่อ) */
  aliases: string[];
  /** สถานที่ที่อาจเป็นที่เดียวกัน (แนะนำให้รวม) */
  similar: { id: string; name: string }[];
  /** สถานที่อื่นทั้งหมด — เลือกรวมเองกรณีระบบไม่แนะนำ */
  others: { id: string; name: string }[];
};

const fileRow = (d: { id: string; title: string | null; fileName: string; mimeType: string | null; sizeBytes: number | null; uploadedAt: Date; uploadedBy: string }): SiteFile => ({
  id: d.id,
  title: d.title,
  fileName: d.fileName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  uploadedAt: d.uploadedAt,
  uploadedBy: d.uploadedBy,
});

export async function getSite(id: string): Promise<SiteDetail | null> {
  const s = await db.site.findUnique({
    where: { id },
    include: {
      region: true,
      _count: { select: { bandwidthDevices: true, bandwidthRoutesFrom: true, bandwidthRoutesTo: true } },
      lineItems: lineOfSite,
      assets: { orderBy: [{ installedAt: "desc" }, { createdAt: "desc" }], include: { ownerCustomer: { select: { companyName: true } }, documents: { orderBy: { uploadedAt: "desc" } } } },
      documents: { where: { siteAssetId: null }, orderBy: { uploadedAt: "desc" } },
      aliases: { orderBy: { createdAt: "asc" }, select: { name: true } },
    },
  });
  if (!s) return null;
  const { similar, all } = await loadSimilarity();
  const contracts = contractsOf(s.lineItems, todayBangkok());

  const ownerIds = await siteCustomerIds(db, s.id);
  const owners = (await db.customer.findMany({ where: { id: { in: ownerIds } }, select: { id: true, companyName: true } }))
    .map((c) => ({
      ...c,
      contractNos: [...new Set(s.lineItems.filter((l) => l.phase.revision.contract.customer.id === c.id).map((l) => l.phase.revision.contract.contractNo))].sort(byThai),
    }))
    .sort((a, b) => byThai(a.companyName, b.companyName));

  return {
    id: s.id,
    name: s.name,
    region: s.region ? { id: s.region.id, ...regionRef(s.region) } : null,
    province: s.province,
    district: s.district,
    mapUrl: s.mapUrl,
    deleted: s.deletedAt !== null,
    keepsHistory: s.lineItems.length + s.assets.length + s.documents.length + s._count.bandwidthDevices + s._count.bandwidthRoutesFrom + s._count.bandwidthRoutesTo > 0,
    historyReasons: [
      s.lineItems.length ? `รายการในสัญญา ${s.lineItems.length} รายการ` : null,
      s.assets.length ? `ทรัพย์สิน ${s.assets.length} รายการ` : null,
      s.documents.length ? `ไฟล์แนบ ${s.documents.length} ไฟล์` : null,
      s._count.bandwidthDevices ? `อุปกรณ์ Bandwidth ${s._count.bandwidthDevices} เครื่อง` : null,
      s._count.bandwidthRoutesFrom + s._count.bandwidthRoutesTo ? `เส้นทาง Bandwidth ${s._count.bandwidthRoutesFrom + s._count.bandwidthRoutesTo} เส้น` : null,
    ].filter((x): x is string => !!x),
    latitude: s.latitude?.toString() ?? null,
    longitude: s.longitude?.toString() ?? null,
    maintenanceNote: s.maintenanceNote,
    maintenanceUpdatedAt: s.maintenanceUpdatedAt,
    maintenanceUpdatedBy: s.maintenanceUpdatedBy,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    contracts,
    assets: s.assets.map((a) => ({
      id: a.id,
      name: a.name,
      detail: a.detail,
      ownerType: a.ownerType,
      ownerCustomerId: a.ownerCustomerId,
      ownerLabel: a.ownerType === "PEA" ? "กฟภ." : a.ownerType === "CUSTOMER" ? (a.ownerCustomer?.companyName ?? "บริษัท") : (a.ownerName ?? "อื่น ๆ"),
      ownerName: a.ownerName,
      installedAt: a.installedAt.toISOString().slice(0, 10),
      createdAt: a.createdAt,
      createdBy: a.createdBy,
      files: a.documents.map(fileRow),
    })),
    maintenanceFiles: s.documents.map(fileRow),
    owners,
    aliases: s.aliases.map((a) => a.name),
    similar: similar.get(s.id) ?? [],
    others: all.filter((x) => x.id !== s.id),
  };
}

/** ตัวเลือกเขต/จังหวัดของฟอร์มสถานที่ (ใช้กฎเดียวกับฟอร์มเส้นทาง) */
export async function loadSiteFormOptions(): Promise<SegmentFormOptions> {
  const [regions, provinces] = await Promise.all([db.region.findMany({ orderBy: { sortOrder: "asc" } }), loadProvinceRules()]);
  return { regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })), provinces };
}

/** ชื่อ (ต้นทาง/ปลายทางของเส้นทาง ฯลฯ) → id สถานที่ที่ชื่อตรงกัน (รวมชื่ออื่น) — ชื่อที่ไม่มีสถานที่ไม่อยู่ใน Map */
export async function siteIdsByName(names: string[]): Promise<Map<string, string>> {
  const keyed = names.map((n) => [n, siteKey(n)] as const);
  const keys = [...new Set(keyed.map(([, k]) => k))];
  const [sites, aliases] = await Promise.all([
    db.site.findMany({ where: { nameKey: { in: keys } }, select: { id: true, nameKey: true } }),
    db.siteAlias.findMany({ where: { nameKey: { in: keys } }, select: { siteId: true, nameKey: true } }),
  ]);
  const byKey = new Map([...aliases.map((a) => [a.nameKey, a.siteId] as const), ...sites.map((s) => [s.nameKey, s.id] as const)]);
  const out = new Map<string, string>();
  for (const [n, k] of keyed) {
    const id = byKey.get(k);
    if (id) out.set(n, id);
  }
  return out;
}
