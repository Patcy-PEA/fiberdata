import "server-only";
import type { AssetOwnerType, BandwidthPortStatus, BandwidthServiceType, ContractStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { countPorts } from "./count";

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export { countPorts, type PortCounts } from "./count";

// ───────────── รายละเอียด ─────────────

export type PortRow = {
  id: string;
  portNo: number;
  status: BandwidthPortStatus;
  ownerType: AssetOwnerType | null;
  ownerCustomer: { id: string; companyName: string } | null;
  ownerName: string | null;
  contract: { id: string; contractNo: string; status: ContractStatus } | null;
  /** เส้นทางในทะเบียน — null = ยังไม่ผูก (port เก่าที่มีแค่ lineOrigin/lineDestination ข้อความ, อ่านอย่างเดียว) */
  route: { id: string; origin: string; destination: string | null } | null;
  lineOrigin: string | null;
  lineDestination: string | null;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
  /** การจองที่ port นี้อยู่ — null = ไม่ได้มาจากการจอง (ยังจองไว้อยู่ = มีการจองและยังไม่ผูกสัญญา) */
  reservation: { id: string; orgName: string; requesterName: string; phone: string | null; reason: string; confirmedAt: Date | null; observed: boolean; usedSince: Date | null; connectedAt: Date | null } | null;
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
          status: true,
          ownerType: true,
          ownerName: true,
          ownerCustomer: { select: { id: true, companyName: true } },
          contract: { select: { id: true, contractNo: true, status: true } },
          route: { select: { id: true, origin: true, destination: true } },
          lineOrigin: true,
          lineDestination: true,
          serviceType: true,
          serviceTypeOther: true,
          note: true,
          reservationId: true,
          contractId: true,
          reservation: { select: { id: true, orgName: true, requesterName: true, phone: true, reason: true, confirmedAt: true, observed: true, usedSince: true, connectedAt: true } },
          updatedBy: true,
          updatedAt: true,
        },
      },
    },
  });
  if (!d) return null;
  const { site, ...rest } = d;
  return { ...rest, site: { ...site, region: site.region ? regionRef(site.region) : null }, counts: countPorts(d.portCount, d.ports) };
}

export type DeviceDetail = NonNullable<Awaited<ReturnType<typeof getDevice>>>;

// ───────────── ตัวเลือกในฟอร์ม ─────────────

export async function loadDeviceFormOptions() {
  const sites = await db.site.findMany({ where: { deletedAt: null }, select: { id: true, name: true } });
  return { sites: sites.sort((a, b) => byThai(a.name, b.name)) };
}
export type DeviceFormOptions = Awaited<ReturnType<typeof loadDeviceFormOptions>>;

export type PortContractOption = { id: string; contractNo: string; customerId: string; status: ContractStatus };

/** บริษัททั้งหมด + สัญญาที่มีรายการ Bandwidth (สัญญาที่ยกเลิกไม่แสดง) + เส้นทางในทะเบียน (ไม่รวมที่ซ่อน) */
export async function loadPortOptions() {
  const [customers, contracts, routes] = await Promise.all([
    db.customer.findMany({ select: { id: true, companyName: true } }),
    db.contract.findMany({
      where: { status: { not: "CANCELLED" }, revisions: { some: { phases: { some: { lineItems: { some: { serviceType: "BANDWIDTH" } } } } } } },
      select: { id: true, contractNo: true, customerId: true, status: true },
    }),
    db.bandwidthRoute.findMany({ where: { deletedAt: null }, select: { id: true, origin: true, destination: true } }),
  ]);
  return {
    customers: customers.sort((a, b) => byThai(a.companyName, b.companyName)),
    contracts: contracts.sort((a, b) => byThai(a.contractNo, b.contractNo)),
    routes: routes.sort((a, b) => byThai(a.origin, b.origin) || byThai(a.destination ?? "", b.destination ?? "")),
  };
}
export type PortOptions = Awaited<ReturnType<typeof loadPortOptions>>;

// ───────────── หน้าสัญญา ─────────────

export type ContractPort = { deviceId: string; deviceName: string; siteName: string; portNo: number };

/** port ของสัญญานี้ที่ผูกเส้นทางในทะเบียน จัดกลุ่มตาม routeId (ใช้กับ bandwidthRouteId ของรายการในสัญญา) */
export async function loadContractPortsByRoute(contractId: string): Promise<Record<string, ContractPort[]>> {
  const ports = await db.bandwidthPort.findMany({
    where: { contractId, routeId: { not: null } },
    orderBy: [{ device: { site: { name: "asc" } } }, { portNo: "asc" }],
    select: { portNo: true, routeId: true, device: { select: { id: true, name: true, site: { select: { name: true } } } } },
  });
  const out: Record<string, ContractPort[]> = {};
  for (const p of ports) (out[p.routeId!] ??= []).push({ deviceId: p.device.id, deviceName: p.device.name, siteName: p.device.site.name, portNo: p.portNo });
  return out;
}

// ───────────── หน้าสถานที่ ─────────────

/** อุปกรณ์ Bandwidth ที่ติดตั้งในสถานที่ + สรุปการใช้ port */
export async function loadSiteDevices(siteId: string) {
  const devices = await db.bandwidthDevice.findMany({
    where: { siteId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, kind: true, portCount: true, ports: { select: { status: true, ownerType: true, contractId: true, reservation: { select: { confirmedAt: true } } } } },
  });
  return devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind, counts: countPorts(d.portCount, d.ports) }));
}
export type SiteDevice = Awaited<ReturnType<typeof loadSiteDevices>>[number];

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
    db.bandwidthPort.count({ where: { contractId: null, reservation: { confirmedAt: null } } }),
  ]);
  // used ไม่รวมที่รอ กบข. ยืนยันจอง (ใบที่ยืนยันแล้วนับเป็นใช้งาน)
  return { devices, ports: ports._sum.portCount ?? 0, used: all - reserved, reserved };
}
