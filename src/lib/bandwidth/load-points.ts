import "server-only";
import type { BandwidthDeviceKind, ContractStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { countPorts, type PortCounts } from "./load";
import { listRoutes, type RouteRow } from "./load-routes";

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export type PointDevice = { id: string; name: string; kind: BandwidthDeviceKind; counts: PortCounts; contractNos: string[] };
export type PointContract = { id: string; contractNo: string; /** ฉบับแก้ไขล่าสุดของสัญญา (0 = ต้นฉบับ) */ revisionNo: number; status: ContractStatus; companyName: string; routes: number; ports: number };

/**
 * "จุด" Bandwidth = สถานที่ (/sites) ที่มีอุปกรณ์ Bandwidth ติดตั้ง หรือเป็นต้นทาง/ปลายทางที่ผูกไว้ของเส้นทางในทะเบียน
 * (เส้นทางผูกสถานที่ด้วย originSiteId/destinationSiteId — ชื่อที่ยังไม่ผูกไม่เป็นจุด แต่ยังเห็นในตารางเส้นทาง)
 */
export type Point = {
  id: string;
  name: string;
  region: RegionRef | null;
  province: string | null;
  district: string | null;
  devices: PointDevice[];
  counts: PortCounts;
  /** สัญญาที่ใช้เส้นทางของจุดนี้ หรือมี port บนอุปกรณ์ของจุดนี้ */
  contracts: PointContract[];
  /** เส้นทางที่ต้นทางหรือปลายทางผูกกับจุดนี้ */
  routes: RouteRow[];
};

export async function getPoint(id: string): Promise<Point | null> {
  const [s, routes] = await Promise.all([
    db.site.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        province: true,
        district: true,
        region: { select: { code: true, office: true, sortOrder: true } },
        bandwidthDevices: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            kind: true,
            portCount: true,
            ports: { select: { status: true, ownerType: true, reservationId: true, contractId: true, reservation: { select: { confirmedAt: true } }, ownerCustomer: { select: { companyName: true } }, contract: { select: { id: true, contractNo: true, status: true } } } },
          },
        },
      },
    }),
    listRoutes({ siteId: id }),
  ]);
  if (!s || (!s.bandwidthDevices.length && !routes.length)) return null;

  const contracts = new Map<string, PointContract>();
  const at = (cid: string, contractNo: string, status: ContractStatus, companyName: string) =>
    contracts.get(cid) ?? contracts.set(cid, { id: cid, contractNo, revisionNo: 0, status, companyName, routes: 0, ports: 0 }).get(cid)!;
  // listRoutes รวมเฉพาะสัญญาที่ไม่ยกเลิก; สถานะจริงเติมด้านล่างพร้อมเลขฉบับ
  for (const r of routes) for (const c of r.contracts) at(c.id, c.contractNo, "ACTIVE", c.companyName).routes++;
  for (const d of s.bandwidthDevices) for (const p of d.ports) if (p.contract) at(p.contract.id, p.contract.contractNo, p.contract.status, p.ownerCustomer?.companyName ?? "").ports++;
  const info = await db.contract.findMany({ where: { id: { in: [...contracts.keys()] } }, select: { id: true, status: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { revisionNo: true } } } });
  for (const k of info) Object.assign(contracts.get(k.id)!, { status: k.status, revisionNo: k.revisions[0]?.revisionNo ?? 0 });

  return {
    id: s.id,
    name: s.name,
    region: s.region ? { code: s.region.code, office: s.region.office, index: s.region.sortOrder } : null,
    province: s.province,
    district: s.district,
    devices: s.bandwidthDevices.map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      counts: countPorts(d.portCount, d.ports),
      contractNos: [...new Set(d.ports.flatMap((p) => (p.contract ? [p.contract.contractNo] : [])))].sort(byThai),
    })),
    counts: countPorts(
      s.bandwidthDevices.reduce((n, d) => n + d.portCount, 0),
      s.bandwidthDevices.flatMap((d) => d.ports),
    ),
    contracts: [...contracts.values()].sort((a, b) => byThai(a.contractNo, b.contractNo)),
    routes,
  };
}
