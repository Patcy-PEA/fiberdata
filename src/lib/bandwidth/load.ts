import "server-only";
import type { AssetOwnerType, BandwidthServiceType, ContractStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { countPorts } from "./count";
import { contractCircuits, pointIdFor, siteKeyMap, type Circuit } from "./circuits";
import { circuitKey } from "./validate";

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export { countPorts, type PortCounts } from "./count";

// ───────────── รายละเอียด ─────────────

export type PortRow = {
  id: string;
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
  /** การจองที่ port นี้อยู่ — null = ไม่ได้มาจากการจอง (ยังจองไว้อยู่ = มีการจองและยังไม่ผูกสัญญา) */
  reservation: { id: string; orgName: string; requesterName: string; phone: string | null; reason: string } | null;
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
          id: true,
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
          reservationId: true,
          contractId: true,
          reservation: { select: { id: true, orgName: true, requesterName: true, phone: true, reason: true } },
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
    select: { id: true, name: true, kind: true, portCount: true, ports: { select: { ownerType: true, reservationId: true, contractId: true } } },
  });
  return devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind, counts: countPorts(d.portCount, d.ports) }));
}
export type SiteDevice = Awaited<ReturnType<typeof loadSiteDevices>>[number];

// ───────────── ลิงก์จากหน้าสัญญาไปหน้าจุด ─────────────

/** รายการ Bandwidth → id จุด (สถานที่) ของต้นทาง ถ้าไม่ตรงใช้ปลายทาง; ไม่ตรงสถานที่ใด = ไม่มีในผลลัพธ์ */
export async function loadLinePoints(lines: { id: string; origin: string; destination: string | null }[]): Promise<Record<string, string>> {
  if (!lines.length) return {};
  const m = await siteKeyMap(db);
  return Object.fromEntries(lines.flatMap((l) => { const id = pointIdFor(m, l.origin, l.destination); return id ? [[l.id, id]] : []; }));
}

// ───────────── หน้ารายการ ─────────────

/** ตัวเลือกตัวกรองเขต + สัญญาที่กรอง (?contract=) */
export async function loadFilterOptions(contractId?: string) {
  const [regions, contract] = await Promise.all([
    db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { code: true, office: true, sortOrder: true } }),
    contractId ? db.contract.findUnique({ where: { id: contractId }, select: { id: true, contractNo: true } }) : null,
  ]);
  return { regions: regions.map(regionRef), contract };
}

/** จำนวนอุปกรณ์ทั้งระบบ และ port ทั้งหมด/ที่มีผู้ใช้ */
export async function loadDeviceTotals() {
  const [devices, ports, all, reserved] = await Promise.all([
    db.bandwidthDevice.count(),
    db.bandwidthDevice.aggregate({ _sum: { portCount: true } }),
    db.bandwidthPort.count(),
    db.bandwidthPort.count({ where: { reservationId: { not: null }, contractId: null } }),
  ]);
  // used ไม่รวมที่จองไว้
  return { devices, ports: ports._sum.portCount ?? 0, used: all - reserved, reserved };
}
