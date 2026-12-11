// ไม่ import "server-only": int test เรียก listRoutes ใน transaction โดยตรง (ใช้ฝั่งเซิร์ฟเวอร์เท่านั้นอยู่แล้ว เพราะต้องใช้ db)
import type { AssetOwnerType, BandwidthPortStatus, BandwidthServiceType, ContractStatus } from "@/generated/prisma/enums";
import { D, fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { RegionRef } from "@/lib/customers/compute";
import { db, type DB, type TX } from "@/lib/db";
import { pickableDevices, type PickDevice } from "./route-devices";

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });
const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });

export type RouteRow = {
  id: string;
  origin: string;
  /** null = จุดเดียว */
  destination: string | null;
  region: RegionRef | null;
  province: string | null;
  /** สัญญาที่ไม่ยกเลิกซึ่งฉบับล่าสุดมีรายการ BANDWIDTH ชี้เส้นทางนี้ (เรียงตามเลขสัญญา) */
  contracts: { id: string; contractNo: string; companyName: string }[];
  /** จำนวน port ที่ routeId ตรงเส้นทางนี้ */
  portsUsed: number;
  /** อุปกรณ์ที่สถานที่ต้นทาง/ปลายทางที่ผูกแล้ว (นับแต่ละสถานที่ครั้งเดียว) */
  devices: number;
  /** อย่างน้อยหนึ่งปลายผูกสถานที่ในทะเบียนแล้ว */
  sitesLinked: boolean;
  /** เลิกใช้แล้ว: เคยมีรายการสัญญาชี้ แต่ตอนนี้ไม่มีสัญญาที่ใช้และไม่มี port (เส้นที่สร้างมือ lineItems = 0 ไม่นับ) — ซ่อนจากรายการโดยปริยาย */
  retired: boolean;
};

export type RouteQuery = { q?: string; region?: string; contract?: string; /** เส้นทางที่ต้นทางหรือปลายทางผูกสถานที่นี้ (หน้าจุด /bandwidth/[siteId]) */ siteId?: string; /** รวมเส้นทางที่เลิกใช้แล้ว (retired) ด้วย */ all?: boolean };

/** รายการเส้นทาง Bandwidth (ไม่รวมที่ซ่อน) — client ใส่ transaction ได้ (ใช้ใน int test) */
export async function listRoutes(query: RouteQuery, client: DB | TX = db): Promise<RouteRow[]> {
  const [routes, contracts] = await Promise.all([
    client.bandwidthRoute.findMany({
      where: {
        deletedAt: null,
        ...(query.region ? { region: { code: query.region } } : {}),
        ...(query.siteId ? { OR: [{ originSiteId: query.siteId }, { destinationSiteId: query.siteId }] } : {}),
      },
      select: {
        id: true,
        origin: true,
        destination: true,
        originSiteId: true,
        destinationSiteId: true,
        province: true,
        region: { select: { code: true, office: true, sortOrder: true } },
        _count: { select: { ports: true, lineItems: true } },
      },
    }),
    // ฉบับล่าสุดของแต่ละสัญญา (take: 1) — เส้นทางที่ฉบับเก่าเคยมีแต่ฉบับล่าสุดตัดออกแล้วไม่นับ
    client.contract.findMany({
      where: { status: { not: "CANCELLED" }, revisions: { some: { phases: { some: { lineItems: { some: { serviceType: "BANDWIDTH", bandwidthRouteId: { not: null } } } } } } } },
      select: {
        id: true,
        contractNo: true,
        customer: { select: { companyName: true } },
        revisions: {
          orderBy: { revisionNo: "desc" },
          take: 1,
          select: { phases: { select: { lineItems: { where: { serviceType: "BANDWIDTH", bandwidthRouteId: { not: null } }, select: { bandwidthRouteId: true } } } } },
        },
      },
    }),
  ]);

  const contractsOf = new Map<string, RouteRow["contracts"]>();
  for (const k of contracts) {
    const ids = new Set((k.revisions[0]?.phases ?? []).flatMap((p) => p.lineItems.map((l) => l.bandwidthRouteId!)));
    for (const id of ids) contractsOf.set(id, [...(contractsOf.get(id) ?? []), { id: k.id, contractNo: k.contractNo, companyName: k.customer.companyName }]);
  }

  const siteIds = [...new Set(routes.flatMap((r) => [r.originSiteId, r.destinationSiteId]).filter((s): s is string => !!s))];
  const devicesAt = new Map<string, number>();
  for (const d of siteIds.length ? await client.bandwidthDevice.findMany({ where: { siteId: { in: siteIds } }, select: { siteId: true } }) : []) devicesAt.set(d.siteId, (devicesAt.get(d.siteId) ?? 0) + 1);

  const q = query.q?.trim().toLowerCase();
  return routes
    .map((r): RouteRow => {
      const ends = [...new Set([r.originSiteId, r.destinationSiteId].filter((s): s is string => !!s))];
      const contractsOfRoute = contractsOf.get(r.id) ?? [];
      return {
        id: r.id,
        origin: r.origin,
        destination: r.destination,
        region: r.region ? regionRef(r.region) : null,
        province: r.province,
        contracts: contractsOfRoute.sort((a, b) => byThai(a.contractNo, b.contractNo)),
        portsUsed: r._count.ports,
        devices: ends.reduce((n, s) => n + (devicesAt.get(s) ?? 0), 0),
        sitesLinked: ends.length > 0,
        retired: r._count.lineItems > 0 && contractsOfRoute.length === 0 && r._count.ports === 0,
      };
    })
    .filter((r) => query.all || !r.retired)
    .filter((r) => !query.contract || r.contracts.some((c) => c.id === query.contract))
    .filter((r) => !q || [r.origin, r.destination ?? "", ...r.contracts.flatMap((c) => [c.contractNo, c.companyName])].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => byThai(a.origin, b.origin) || byThai(a.destination ?? "", b.destination ?? ""));
}

/** ตัวเลือกในฟอร์มเส้นทาง: สถานที่ในทะเบียน + เขต (มี id เพราะฟอร์มส่ง regionId) */
export async function loadRouteFormOptions() {
  const [sites, regions] = await Promise.all([db.site.findMany({ where: { deletedAt: null }, select: { id: true, name: true, regionId: true, province: true, district: true } }), db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, code: true, office: true, sortOrder: true } })]);
  return { sites: sites.sort((a, b) => byThai(a.name, b.name)), regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })) };
}
export type RouteFormOptions = Awaited<ReturnType<typeof loadRouteFormOptions>>;

// ───────────── หน้ารายละเอียดเส้นทาง ─────────────

export type RouteEnd = { role: "ต้นทาง" | "ปลายทาง"; name: string; siteId: string | null };

export type RouteContract = {
  id: string;
  contractNo: string;
  status: ContractStatus;
  companyName: string;
  customerId: string;
  /** ฉบับล่าสุดของสัญญา */
  revisionNo: number;
  signedDate: string | null;
  startDate: string | null;
  endDate: string | null;
  /** ของรายการที่ชี้เส้นทางนี้ในระยะที่มีผล ณ วันนี้ */
  mbps: string | null;
  circuitCount: number | null;
  /** บาท/เดือน (Decimal เป็น string) รวมรายการของสัญญานี้ที่ชี้เส้นทางนี้ในระยะที่มีผล */
  monthly: string;
  /** บริษัทอื่นที่ใช้เส้นทางนี้ร่วมกัน */
  sharedWith: string[];
};

export type RoutePort = {
  /** id ของแถว BandwidthPort — ใช้กรองประวัติ (AuditLog.entityId) */
  id: string;
  deviceId: string;
  deviceName: string;
  siteId: string;
  siteName: string;
  portCount: number;
  portNo: number;
  status: BandwidthPortStatus;
  ownerType: AssetOwnerType | null;
  ownerName: string | null;
  /** ชื่อที่แสดง: บริษัท หรือชื่อระบบงาน/ผู้ใช้ — null เมื่อชำรุด/จอง (ไม่มีผู้ใช้) */
  owner: string | null;
  contractId: string | null;
  contractNo: string | null;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
  /** คู่ของวงจร (ต้นทาง ↔ ปลายทาง) — ดู pairs.ts */
  pairKey: string | null;
  updatedBy: string;
  updatedAt: Date;
};

export type RouteDetail = Omit<RouteRow, "contracts"> & {
  regionId: string | null;
  district: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** ถูกซ่อน (deletedAt) — ยังมีสัญญา/port อ้างอิง หน้าแสดงอ่านอย่างเดียว */
  hidden: boolean;
  /** มีรายการสัญญา/port อ้างอิง → ลบแล้วจะ "ซ่อน" ไม่ใช่ลบจริง (เหมือน deleteRouteTx) */
  referenced: boolean;
  originSite: { id: string; name: string } | null;
  destinationSite: { id: string; name: string } | null;
  ends: RouteEnd[];
  contracts: RouteContract[];
  ports: RoutePort[];
};

/** เส้นทางตาม id — คืนเส้นทางที่ซ่อนด้วย (hidden: true) เพราะหน้าสัญญา/port ยังลิงก์มา; ไม่มี = null */
export async function getRoute(id: string, client: DB | TX = db): Promise<RouteDetail | null> {
  const r = await client.bandwidthRoute.findUnique({
    where: { id },
    select: {
      id: true,
      origin: true,
      destination: true,
      regionId: true,
      province: true,
      district: true,
      note: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
      originSite: { select: { id: true, name: true } },
      destinationSite: { select: { id: true, name: true } },
      region: { select: { code: true, office: true, sortOrder: true } },
      ports: {
        orderBy: [{ device: { site: { name: "asc" } } }, { device: { name: "asc" } }, { portNo: "asc" }],
        select: {
          id: true,
          portNo: true,
          status: true,
          ownerType: true,
          ownerName: true,
          ownerCustomer: { select: { companyName: true } },
          contract: { select: { id: true, contractNo: true } },
          serviceType: true,
          serviceTypeOther: true,
          note: true,
          pairKey: true,
          updatedBy: true,
          updatedAt: true,
          device: { select: { id: true, name: true, portCount: true, siteId: true, site: { select: { name: true } } } },
        },
      },
      _count: { select: { lineItems: true } },
    },
  });
  if (!r) return null;

  const contracts = await client.contract.findMany({
    where: { status: { not: "CANCELLED" }, revisions: { some: { phases: { some: { lineItems: { some: { serviceType: "BANDWIDTH", bandwidthRouteId: id } } } } } } },
    select: {
      id: true,
      contractNo: true,
      status: true,
      signedDate: true,
      startDate: true,
      endDate: true,
      customer: { select: { id: true, companyName: true } },
      revisions: {
        orderBy: { revisionNo: "desc" },
        take: 1,
        select: {
          revisionNo: true,
          phases: {
            orderBy: { phaseNo: "asc" },
            select: {
              effectiveStart: true,
              effectiveEnd: true,
              lineItems: { where: { serviceType: "BANDWIDTH", bandwidthRouteId: id }, orderBy: { lineNo: "asc" }, select: { quantity: true, circuitCount: true, monthlyAmount: true } },
            },
          },
        },
      },
    },
  });
  const today = todayBangkok();
  const used: RouteContract[] = [];
  for (const k of contracts) {
    const rev = k.revisions[0];
    // ฉบับล่าสุดไม่มีรายการชี้เส้นทางนี้แล้ว = ไม่นับ (เหมือน listRoutes)
    const phases = (rev?.phases ?? []).map((p) => ({ ...p, effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : "0000-01-01", effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : "9999-12-31" }));
    if (!phases.some((p) => p.lineItems.length)) continue;
    // ระยะที่มีผลที่มีรายการของเส้นทางนี้ — ไม่มีก็ใช้ระยะแรกที่มีรายการ
    const eff = phases[effectivePhaseIndex(phases, today)];
    const lines = (eff?.lineItems.length ? eff : phases.find((p) => p.lineItems.length)!).lineItems;
    used.push({
      id: k.id,
      contractNo: k.contractNo,
      status: k.status,
      companyName: k.customer.companyName,
      customerId: k.customer.id,
      revisionNo: rev.revisionNo,
      signedDate: k.signedDate ? fromDbDate(k.signedDate) : null,
      startDate: k.startDate ? fromDbDate(k.startDate) : null,
      endDate: k.endDate ? fromDbDate(k.endDate) : null,
      mbps: lines[0].quantity?.toString() ?? null,
      circuitCount: lines[0].circuitCount,
      monthly: lines.reduce((s, l) => s.plus(D(l.monthlyAmount.toString())), D(0)).toFixed(2),
      sharedWith: [],
    });
  }
  used.sort((a, b) => byThai(a.contractNo, b.contractNo));
  for (const c of used) c.sharedWith = [...new Set(used.filter((o) => o.customerId !== c.customerId).map((o) => o.companyName))].sort(byThai);

  const ports: RoutePort[] = r.ports.map((p) => ({
    id: p.id,
    deviceId: p.device.id,
    deviceName: p.device.name,
    siteId: p.device.siteId,
    siteName: p.device.site.name,
    portCount: p.device.portCount,
    portNo: p.portNo,
    status: p.status,
    ownerType: p.ownerType,
    ownerName: p.ownerName,
    owner: p.ownerCustomer?.companyName ?? p.ownerName ?? (p.status === "IN_USE" ? "ผู้ใช้งาน" : null),
    contractId: p.contract?.id ?? null,
    contractNo: p.contract?.contractNo ?? null,
    serviceType: p.serviceType,
    serviceTypeOther: p.serviceTypeOther,
    note: p.note,
    pairKey: p.pairKey,
    updatedBy: p.updatedBy,
    updatedAt: p.updatedAt,
  }));
  // ปลายที่ผูกสถานที่แล้วใช้ชื่อสถานที่ในทะเบียน — ปลายที่ยังไม่ผูก = siteId null (ฟอร์มเพิ่มอุปกรณ์ปิดตัวเลือกนั้น)
  const ends: RouteEnd[] = [{ role: "ต้นทาง", name: r.originSite?.name ?? r.origin, siteId: r.originSite?.id ?? null }, ...(r.destination ? [{ role: "ปลายทาง" as const, name: r.destinationSite?.name ?? r.destination, siteId: r.destinationSite?.id ?? null }] : [])];
  const siteIds = [...new Set(ends.map((e) => e.siteId).filter((s): s is string => !!s))];
  const devices = siteIds.length ? await client.bandwidthDevice.count({ where: { siteId: { in: siteIds } } }) : 0;

  return {
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    region: r.region ? regionRef(r.region) : null,
    regionId: r.regionId,
    province: r.province,
    district: r.district,
    note: r.note,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    hidden: r.deletedAt !== null,
    referenced: r._count.lineItems + ports.length > 0,
    originSite: r.originSite,
    destinationSite: r.destinationSite,
    ends,
    contracts: used,
    ports,
    portsUsed: ports.length,
    devices,
    sitesLinked: siteIds.length > 0,
    retired: r._count.lineItems > 0 && used.length === 0 && ports.length === 0,
  };
}

/** อุปกรณ์ทั้งหมด + ผู้ใช้ของแต่ละ port (พร้อม routeId) — ใช้วาดตาราง port ในหน้าเส้นทาง: port ของเส้นทางนี้ vs ผู้ใช้อื่น */
export async function loadAssignDevices() {
  const devices = await db.bandwidthDevice.findMany({
    select: {
      id: true,
      name: true,
      kind: true,
      portCount: true,
      siteId: true,
      site: { select: { name: true } },
      ports: {
        orderBy: { portNo: "asc" },
        select: {
          portNo: true,
          routeId: true,
          route: { select: { origin: true, destination: true } },
          pairKey: true,
          status: true,
          reservation: { select: { id: true, confirmedAt: true } },
          ownerType: true,
          ownerName: true,
          ownerUnit: true,
          ownerCustomer: { select: { companyName: true } },
          contract: { select: { id: true, contractNo: true } },
          serviceType: true,
          serviceTypeOther: true,
          note: true,
          updatedBy: true,
          updatedAt: true,
        },
      },
    },
  });
  return devices
    .map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      siteId: d.siteId,
      siteName: d.site.name,
      portCount: d.portCount,
      ports: d.ports.map((p) => ({
        portNo: p.portNo,
        routeId: p.routeId,
        /** ชื่อเส้นทางของ port (ต้นทาง → ปลายทาง) — แผง port ที่เป็นของเส้นทางอื่นแสดงชื่อ */
        routeName: p.route ? (p.route.destination ? `${p.route.origin} → ${p.route.destination}` : p.route.origin) : null,
        /** คู่ของวงจร: สอง port ที่ pairKey เท่ากัน */
        pairKey: p.pairKey,
        status: p.status,
        /** การจองที่ port นี้อยู่ (รอ กบข. ยืนยันจอง + ไม่มีสัญญา = สถานะ "จอง" — ดู portState) */
        reservation: p.reservation,
        ownerType: p.ownerType,
        owner: p.ownerCustomer?.companyName ?? p.ownerName ?? (p.status === "IN_USE" ? "ผู้ใช้งาน" : null),
        /** ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ) ของ port กฟภ. — owner = ระบบงาน */
        ownerUnit: p.ownerUnit,
        contractId: p.contract?.id ?? null,
        contractNo: p.contract?.contractNo ?? null,
        serviceType: p.serviceType,
        serviceTypeOther: p.serviceTypeOther,
        note: p.note,
        updatedBy: p.updatedBy,
        updatedAt: p.updatedAt,
      })),
    }))
    .sort((a, b) => byThai(a.siteName, b.siteName) || byThai(a.name, b.name));
}
export type AssignDevice = Awaited<ReturnType<typeof loadAssignDevices>>[number];

/** ชื่อเส้นทางแบบเดียวกับหัวข้อหน้าเส้นทาง (routeId → "ต้นทาง → ปลายทาง") */
export async function loadRouteNames(routeIds: string[]): Promise<Record<string, string>> {
  if (!routeIds.length) return {};
  const routes = await db.bandwidthRoute.findMany({ where: { id: { in: routeIds }, deletedAt: null }, select: { id: true, origin: true, destination: true } });
  return Object.fromEntries(routes.map((r) => [r.id, r.destination ? `${r.origin} → ${r.destination}` : r.origin]));
}

/** อุปกรณ์ที่เลือกวาง port ได้ของแต่ละเส้นทาง (routeId → อุปกรณ์) — ใช้แผง "ระบุ port" ในหน้าสัญญา ตรรกะเดียวกับหน้าเส้นทาง */
export async function loadPortTargets(routeIds: string[]): Promise<Record<string, PickDevice[]>> {
  if (!routeIds.length) return {};
  const [routes, all] = await Promise.all([
    db.bandwidthRoute.findMany({
      where: { id: { in: routeIds }, deletedAt: null },
      select: { id: true, origin: true, destination: true, originSite: { select: { id: true, name: true } }, destinationSite: { select: { id: true, name: true } }, ports: { select: { deviceId: true } } },
    }),
    loadAssignDevices(),
  ]);
  return Object.fromEntries(
    routes.map((r) => {
      const ends: RouteEnd[] = [{ role: "ต้นทาง", name: r.originSite?.name ?? r.origin, siteId: r.originSite?.id ?? null }, ...(r.destination ? [{ role: "ปลายทาง" as const, name: r.destinationSite?.name ?? r.destination, siteId: r.destinationSite?.id ?? null }] : [])];
      return [r.id, pickableDevices({ ends, routePortDeviceIds: r.ports.map((p) => p.deviceId), all, hasContracts: true, canEdit: true })];
    }),
  );
}

/**
 * id ของ port ที่เคยถูก "ล้าง/ลบ" ออกจากเส้นทางนี้ — AuditLog ไม่มีคอลัมน์เส้นทาง แต่แถวที่ถูกลบถูกบันทึกทั้งแถวเป็น oldValue (มี routeId)
 * port ที่ยังอยู่รู้ routeId จากตารางอยู่แล้ว จึงไม่ต้องหาจาก audit; แถวที่ลบแล้วผูกเส้นทางอื่นไม่ได้อีก ประวัติจึงไม่ปนเส้นทางอื่น (ใช้กับประวัติหน้าเส้นทาง — history.ts)
 */
export async function removedPortIdsOfRoute(routeId: string, client: DB | TX = db): Promise<string[]> {
  const rows = await client.auditLog.findMany({
    where: { entity: "BandwidthPort", field: null, oldValue: { path: ["routeId"], equals: routeId } },
    select: { entityId: true },
    distinct: ["entityId"],
  });
  return rows.map((r) => r.entityId);
}
