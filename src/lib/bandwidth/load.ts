import "server-only";
import type { AssetOwnerType, BandwidthDeviceKind, BandwidthServiceType, ContractStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { contractCircuits, type Circuit } from "./circuits";
import { circuitKey } from "./validate";

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export type PortCounts = { total: number; customer: number; pea: number; other: number; free: number };

function countPorts(total: number, ports: { ownerType: AssetOwnerType }[]): PortCounts {
  const n = (t: AssetOwnerType) => ports.filter((p) => p.ownerType === t).length;
  return { total, customer: n("CUSTOMER"), pea: n("PEA"), other: n("OTHER"), free: Math.max(0, total - ports.length) };
}

// ───────────── รายการ ─────────────

export type DeviceListItem = {
  id: string;
  name: string;
  kind: BandwidthDeviceKind;
  site: { id: string; name: string };
  region: RegionRef | null;
  province: string | null;
  counts: PortCounts;
  customers: string[];
  contractNos: string[];
  updatedAt: Date;
};

export type DeviceQuery = { q?: string; region?: string; kind?: string; contract?: string };

export async function listDevices(query: DeviceQuery) {
  const [devices, regions, contract] = await Promise.all([
    db.bandwidthDevice.findMany({
      select: {
        id: true,
        name: true,
        kind: true,
        portCount: true,
        updatedAt: true,
        site: { select: { id: true, name: true, province: true, region: { select: { code: true, office: true, sortOrder: true } } } },
        ports: {
          select: { ownerType: true, ownerName: true, ownerCustomer: { select: { companyName: true } }, contract: { select: { id: true, contractNo: true } }, updatedAt: true },
        },
      },
    }),
    db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { code: true, office: true, sortOrder: true } }),
    query.contract ? db.contract.findUnique({ where: { id: query.contract }, select: { id: true, contractNo: true } }) : null,
  ]);
  const q = query.q?.trim().toLowerCase();
  const items: DeviceListItem[] = devices
    .filter((d) => !query.region || d.site.region?.code === query.region)
    .filter((d) => !query.kind || d.kind === query.kind)
    .filter((d) => !query.contract || d.ports.some((p) => p.contract?.id === query.contract))
    .filter(
      (d) =>
        !q ||
        [d.name, d.site.name, d.site.province ?? "", ...d.ports.flatMap((p) => [p.ownerName ?? "", p.ownerCustomer?.companyName ?? "", p.contract?.contractNo ?? ""])].some((s) =>
          s.toLowerCase().includes(q),
        ),
    )
    .map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      site: { id: d.site.id, name: d.site.name },
      region: d.site.region ? regionRef(d.site.region) : null,
      province: d.site.province,
      counts: countPorts(d.portCount, d.ports),
      customers: [...new Set(d.ports.flatMap((p) => (p.ownerCustomer ? [p.ownerCustomer.companyName] : [])))].sort(byThai),
      contractNos: [...new Set(d.ports.flatMap((p) => (p.contract ? [p.contract.contractNo] : [])))].sort(byThai),
      updatedAt: new Date(Math.max(d.updatedAt.getTime(), ...d.ports.map((p) => p.updatedAt.getTime()))),
    }))
    .sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || byThai(a.site.name, b.site.name) || byThai(a.name, b.name));
  return { items, regions: regions.map(regionRef), contract };
}

// ───────────── รายละเอียด ─────────────

export type PortRow = {
  portNo: number;
  ownerType: AssetOwnerType;
  ownerCustomer: { id: string; companyName: string } | null;
  ownerName: string | null;
  contract: { id: string; contractNo: string; status: ContractStatus } | null;
  lineOrigin: string | null;
  lineDestination: string | null;
  /** วงจรในฉบับล่าสุดของสัญญา — null = ไม่พบแล้ว (เปลี่ยนต้นทาง/ปลายทาง หรือเลิกวงจร) */
  circuit: Circuit | null;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
  updatedBy: string;
  updatedAt: Date;
};

export async function getDevice(id: string) {
  const d = await db.bandwidthDevice.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      kind: true,
      standard: true,
      atOffice: true,
      portCount: true,
      note: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
      site: { select: { id: true, name: true, province: true, district: true, region: { select: { code: true, office: true, sortOrder: true } } } },
      ports: {
        orderBy: { portNo: "asc" },
        select: {
          portNo: true,
          ownerType: true,
          ownerName: true,
          ownerCustomer: { select: { id: true, companyName: true } },
          contract: { select: { id: true, contractNo: true, status: true } },
          lineOrigin: true,
          lineDestination: true,
          serviceType: true,
          serviceTypeOther: true,
          note: true,
          updatedBy: true,
          updatedAt: true,
        },
      },
    },
  });
  if (!d) return null;
  const circuits = await contractCircuits(db, [...new Set(d.ports.flatMap((p) => (p.contract ? [p.contract.id] : [])))]);
  const ports: PortRow[] = d.ports.map((p) => {
    const key = p.lineOrigin ? circuitKey(p.lineOrigin, p.lineDestination) : null;
    return { ...p, circuit: (key && p.contract && circuits.get(p.contract.id)?.find((c) => c.key === key)) || null };
  });
  const { site, ...rest } = d;
  return { ...rest, site: { ...site, region: site.region ? regionRef(site.region) : null }, ports, counts: countPorts(d.portCount, d.ports) };
}

export type DeviceDetail = NonNullable<Awaited<ReturnType<typeof getDevice>>>;

// ───────────── ตัวเลือกในฟอร์ม ─────────────

export async function loadDeviceFormOptions() {
  const sites = await db.site.findMany({ select: { id: true, name: true } });
  return { sites: sites.sort((a, b) => byThai(a.name, b.name)) };
}
export type DeviceFormOptions = Awaited<ReturnType<typeof loadDeviceFormOptions>>;

export type PortContractOption = { id: string; contractNo: string; customerId: string; status: ContractStatus; circuits: Circuit[] };

/** คู่สัญญาทั้งหมด + สัญญาที่ฉบับล่าสุดมีรายการ Bandwidth (สัญญาที่ยกเลิกไม่แสดง) */
export async function loadPortOptions() {
  const [customers, contracts] = await Promise.all([
    db.customer.findMany({ select: { id: true, companyName: true } }),
    db.contract.findMany({
      where: { status: { not: "CANCELLED" }, revisions: { some: { phases: { some: { lineItems: { some: { serviceType: "BANDWIDTH" } } } } } } },
      select: { id: true, contractNo: true, customerId: true, status: true },
    }),
  ]);
  const circuits = await contractCircuits(db, contracts.map((k) => k.id));
  return {
    customers: customers.sort((a, b) => byThai(a.companyName, b.companyName)),
    contracts: contracts
      .map((k) => ({ ...k, circuits: circuits.get(k.id) ?? [] }))
      .filter((k) => k.circuits.length)
      .sort((a, b) => byThai(a.contractNo, b.contractNo)),
  };
}
export type PortOptions = Awaited<ReturnType<typeof loadPortOptions>>;

// ───────────── หน้าสัญญา ─────────────

export type ContractPort = { deviceId: string; deviceName: string; siteName: string; portNo: number };

/** port ที่ผูกกับวงจรของสัญญา จัดกลุ่มตามคีย์ต้นทาง–ปลายทาง (circuitKey) */
export async function loadContractPorts(contractId: string): Promise<Record<string, ContractPort[]>> {
  const ports = await db.bandwidthPort.findMany({
    where: { contractId, lineOrigin: { not: null } },
    orderBy: [{ device: { site: { name: "asc" } } }, { portNo: "asc" }],
    select: { portNo: true, lineOrigin: true, lineDestination: true, device: { select: { id: true, name: true, site: { select: { name: true } } } } },
  });
  const out: Record<string, ContractPort[]> = {};
  for (const p of ports) (out[circuitKey(p.lineOrigin!, p.lineDestination)] ??= []).push({ deviceId: p.device.id, deviceName: p.device.name, siteName: p.device.site.name, portNo: p.portNo });
  return out;
}

// ───────────── หน้าสถานที่ ─────────────

/** อุปกรณ์ Bandwidth ที่ติดตั้งในสถานที่ + สรุปการใช้ port */
export async function loadSiteDevices(siteId: string) {
  const devices = await db.bandwidthDevice.findMany({
    where: { siteId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, kind: true, portCount: true, ports: { select: { ownerType: true } } },
  });
  return devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind, counts: countPorts(d.portCount, d.ports) }));
}
export type SiteDevice = Awaited<ReturnType<typeof loadSiteDevices>>[number];
