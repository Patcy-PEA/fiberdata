// ไม่ import "server-only": int test เรียก listRoutes ใน transaction โดยตรง (ใช้ฝั่งเซิร์ฟเวอร์เท่านั้นอยู่แล้ว เพราะต้องใช้ db)
import type { RegionRef } from "@/lib/customers/compute";
import { db, type DB, type TX } from "@/lib/db";

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });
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
};

export type RouteQuery = { q?: string; region?: string; contract?: string };

/** รายการเส้นทาง Bandwidth (ไม่รวมที่ซ่อน) — client ใส่ transaction ได้ (ใช้ใน int test) */
export async function listRoutes(query: RouteQuery, client: DB | TX = db): Promise<RouteRow[]> {
  const [routes, contracts] = await Promise.all([
    client.bandwidthRoute.findMany({
      where: { deletedAt: null, ...(query.region ? { region: { code: query.region } } : {}) },
      select: {
        id: true,
        origin: true,
        destination: true,
        originSiteId: true,
        destinationSiteId: true,
        province: true,
        region: { select: { code: true, office: true, sortOrder: true } },
        _count: { select: { ports: true } },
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
      return {
        id: r.id,
        origin: r.origin,
        destination: r.destination,
        region: r.region ? regionRef(r.region) : null,
        province: r.province,
        contracts: (contractsOf.get(r.id) ?? []).sort((a, b) => byThai(a.contractNo, b.contractNo)),
        portsUsed: r._count.ports,
        devices: ends.reduce((n, s) => n + (devicesAt.get(s) ?? 0), 0),
        sitesLinked: ends.length > 0,
      };
    })
    .filter((r) => !query.contract || r.contracts.some((c) => c.id === query.contract))
    .filter((r) => !q || [r.origin, r.destination ?? "", ...r.contracts.flatMap((c) => [c.contractNo, c.companyName])].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => byThai(a.origin, b.origin) || byThai(a.destination ?? "", b.destination ?? ""));
}

/** ตัวเลือกในฟอร์มเส้นทาง: สถานที่ในทะเบียน + เขต (มี id เพราะฟอร์มส่ง regionId) */
export async function loadRouteFormOptions() {
  const [sites, regions] = await Promise.all([db.site.findMany({ select: { id: true, name: true } }), db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, code: true, office: true, sortOrder: true } })]);
  return { sites: sites.sort((a, b) => byThai(a.name, b.name)), regions: regions.map((r) => ({ id: r.id, ...regionRef(r) })) };
}
export type RouteFormOptions = Awaited<ReturnType<typeof loadRouteFormOptions>>;
