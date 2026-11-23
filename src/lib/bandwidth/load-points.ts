import "server-only";
import type { BandwidthDeviceKind, ContractStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { siteKey } from "@/lib/sites/validate";
import { countPorts, type PortCounts } from "./load";
import { listCircuits, type CircuitRow } from "./load-circuits";

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export type PointDevice = { id: string; name: string; kind: BandwidthDeviceKind; counts: PortCounts; contractNos: string[] };
export type PointContract = { id: string; contractNo: string; /** ฉบับแก้ไขล่าสุดของสัญญา (0 = ต้นฉบับ) */ revisionNo: number; status: ContractStatus; companyName: string; circuits: number; ports: number };

/**
 * "จุด" Bandwidth = สถานที่ (/sites) ที่มีอุปกรณ์ Bandwidth ติดตั้ง หรือเป็นต้นทาง/ปลายทางของวงจรในสัญญา
 * (จับคู่ชื่อวงจรกับชื่อ/ชื่ออื่นของสถานที่ด้วย siteKey — ปลายทางที่ไม่ตรงกับสถานที่ใดไม่เป็นจุด แต่ยังเห็นในรายการวงจรตามสัญญา)
 */
export type Point = {
  id: string;
  name: string;
  region: RegionRef | null;
  province: string | null;
  district: string | null;
  devices: PointDevice[];
  counts: PortCounts;
  contracts: PointContract[];
  /** วงจรในสัญญาที่ต้นทางหรือปลายทางเป็นจุดนี้ */
  circuits: CircuitRow[];
};

export type PointQuery = { q?: string; region?: string; kind?: string; contract?: string };

async function loadAllPoints(contract?: string): Promise<Point[]> {
  const [sites, circuits] = await Promise.all([
    db.site.findMany({
      select: {
        id: true,
        name: true,
        nameKey: true,
        province: true,
        district: true,
        region: { select: { code: true, office: true, sortOrder: true } },
        aliases: { select: { nameKey: true } },
        bandwidthDevices: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            kind: true,
            portCount: true,
            ports: { select: { ownerType: true, ownerCustomer: { select: { companyName: true } }, contract: { select: { id: true, contractNo: true, status: true } } } },
          },
        },
      },
    }),
    listCircuits(contract ? { contract } : {}),
  ]);

  const contractIds = new Set([...circuits.map((c) => c.contractId), ...sites.flatMap((s) => s.bandwidthDevices.flatMap((d) => d.ports.flatMap((p) => (p.contract ? [p.contract.id] : []))))]);
  const latest = await db.contractRevision.findMany({ where: { contractId: { in: [...contractIds] } }, orderBy: { revisionNo: "desc" }, distinct: ["contractId"], select: { contractId: true, revisionNo: true } });
  const revisionOf = new Map(latest.map((r) => [r.contractId, r.revisionNo]));

  const siteByKey = new Map<string, string>();
  for (const s of sites) for (const k of [s.nameKey, ...s.aliases.map((a) => a.nameKey)]) siteByKey.set(k, s.id);
  const circuitsAt = new Map<string, CircuitRow[]>();
  for (const c of circuits) {
    const ids = new Set([c.origin, c.destination].filter((x): x is string => !!x).flatMap((n) => siteByKey.get(siteKey(n)) ?? []));
    for (const id of ids) circuitsAt.set(id, [...(circuitsAt.get(id) ?? []), c]);
  }

  const points: Point[] = [];
  for (const s of sites) {
    const rows = circuitsAt.get(s.id) ?? [];
    if (!s.bandwidthDevices.length && !rows.length) continue;
    const contracts = new Map<string, PointContract>();
    const at = (id: string, contractNo: string, status: ContractStatus, companyName: string) =>
      contracts.get(id) ?? contracts.set(id, { id, contractNo, revisionNo: revisionOf.get(id) ?? 0, status, companyName, circuits: 0, ports: 0 }).get(id)!;
    for (const c of rows) at(c.contractId, c.contractNo, c.status, c.companyName).circuits++;
    for (const d of s.bandwidthDevices) for (const p of d.ports) if (p.contract) at(p.contract.id, p.contract.contractNo, p.contract.status, p.ownerCustomer?.companyName ?? "").ports++;
    points.push({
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
      circuits: rows,
    });
  }
  return points.sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || byThai(a.name, b.name));
}

export async function listPoints(query: PointQuery) {
  const [all, regions, contract] = await Promise.all([
    loadAllPoints(query.contract),
    db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { code: true, office: true, sortOrder: true } }),
    query.contract ? db.contract.findUnique({ where: { id: query.contract }, select: { id: true, contractNo: true } }) : null,
  ]);
  const q = query.q?.trim().toLowerCase();
  const items = all
    .filter((p) => !query.region || p.region?.code === query.region)
    .filter((p) => !query.kind || p.devices.some((d) => d.kind === query.kind))
    .filter((p) => !query.contract || p.contracts.some((c) => c.id === query.contract))
    .filter(
      (p) =>
        !q ||
        [p.name, p.province ?? "", ...p.devices.map((d) => d.name), ...p.contracts.flatMap((c) => [c.contractNo, c.companyName])].some((s) => s.toLowerCase().includes(q)),
    );
  return { items, regions: regions.map((r) => ({ code: r.code, office: r.office, index: r.sortOrder })), contract };
}

export async function getPoint(id: string): Promise<Point | null> {
  return (await loadAllPoints()).find((p) => p.id === id) ?? null;
}
