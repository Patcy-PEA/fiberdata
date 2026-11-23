import "server-only";
import type { BandwidthServiceType, ContractStatus } from "@/generated/prisma/enums";
import { D, fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { pointIdFor, siteKeyMap } from "./circuits";
import type { ContractPort } from "./load";
import { siteKey } from "@/lib/sites/validate";
import { circuitKey } from "./validate";

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });
const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

export type CircuitRow = {
  /** id รายการในสัญญา → หน้า /bandwidth/circuits/[lineId] */
  lineId: string;
  contractId: string;
  contractNo: string;
  status: ContractStatus;
  companyName: string;
  region: RegionRef | null;
  origin: string;
  /** null = จุดเดียว */
  destination: string | null;
  mbps: string | null;
  circuitCount: number | null;
  /** บาท/เดือน (Decimal เป็น string) */
  monthly: string;
  /** port ที่กำหนดให้วงจรนี้แล้ว (จากหน้าอุปกรณ์) */
  ports: ContractPort[];
  /** จุด (สถานที่) ของวงจรสำหรับลิงก์ไป /bandwidth/[id] — null = ไม่ตรงสถานที่ใดในระบบ */
  pointId: string | null;
};

export type CircuitQuery = { q?: string; region?: string; contract?: string };

/**
 * วงจร Bandwidth ตามสัญญา = รายการ BANDWIDTH ของระยะที่มีผล ณ วันนี้ในฉบับแก้ไขล่าสุด (สัญญาที่ยกเลิกไม่นับ)
 * ใช้แสดงรายละเอียดต้นทาง–ปลายทาง/Mbps/ค่าบริการ และบอกว่าวงจรไหนยังไม่ได้กำหนด port
 */
export async function listCircuits(query: CircuitQuery): Promise<CircuitRow[]> {
  const today = todayBangkok();
  const contracts = await db.contract.findMany({
    where: {
      status: { not: "CANCELLED" },
      ...(query.contract ? { id: query.contract } : {}),
      ...(query.region ? { region: { code: query.region } } : {}),
      revisions: { some: { phases: { some: { lineItems: { some: { serviceType: "BANDWIDTH" } } } } } },
    },
    select: {
      id: true,
      contractNo: true,
      status: true,
      customer: { select: { companyName: true } },
      region: { select: { code: true, office: true, sortOrder: true } },
      revisions: {
        orderBy: { revisionNo: "desc" },
        take: 1,
        select: {
          phases: {
            orderBy: { phaseNo: "asc" },
            select: {
              effectiveStart: true,
              effectiveEnd: true,
              lineItems: { where: { serviceType: "BANDWIDTH" }, orderBy: { lineNo: "asc" }, select: { id: true, origin: true, destination: true, quantity: true, circuitCount: true, monthlyAmount: true } },
            },
          },
        },
      },
    },
  });
  const ports = await db.bandwidthPort.findMany({
    where: { contractId: { in: contracts.map((k) => k.id) }, lineOrigin: { not: null } },
    orderBy: [{ device: { site: { name: "asc" } } }, { portNo: "asc" }],
    select: { contractId: true, portNo: true, lineOrigin: true, lineDestination: true, device: { select: { id: true, name: true, site: { select: { name: true } } } } },
  });
  const portsOf = new Map<string, ContractPort[]>();
  for (const p of ports) {
    const k = `${p.contractId}|${circuitKey(p.lineOrigin!, p.lineDestination)}`;
    portsOf.set(k, [...(portsOf.get(k) ?? []), { deviceId: p.device.id, deviceName: p.device.name, siteName: p.device.site.name, portNo: p.portNo }]);
  }

  const siteMap = await siteKeyMap(db);
  const rows: CircuitRow[] = [];
  for (const k of contracts) {
    const phases = (k.revisions[0]?.phases ?? []).map((p) => ({ ...p, effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : "0000-01-01", effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : "9999-12-31" }));
    const eff = phases[effectivePhaseIndex(phases, today)];
    for (const l of eff?.lineItems ?? []) {
      rows.push({
        lineId: l.id,
        contractId: k.id,
        contractNo: k.contractNo,
        status: k.status,
        companyName: k.customer.companyName,
        region: k.region ? { code: k.region.code, office: k.region.office, index: k.region.sortOrder } : null,
        origin: l.origin,
        destination: l.destination,
        mbps: l.quantity?.toString() ?? null,
        circuitCount: l.circuitCount,
        monthly: D(l.monthlyAmount.toString()).toFixed(2),
        ports: portsOf.get(`${k.id}|${circuitKey(l.origin, l.destination)}`) ?? [],
        pointId: pointIdFor(siteMap, l.origin, l.destination) ?? null,
      });
    }
  }
  const q = query.q?.trim().toLowerCase();
  return rows
    .filter((r) => !q || [r.contractNo, r.companyName, r.origin, r.destination ?? "", ...r.ports.map((p) => `${p.siteName} ${p.deviceName}`)].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => byThai(a.contractNo, b.contractNo) || byThai(a.origin, b.origin));
}

// ───────────── หน้ารายละเอียดวงจร ─────────────

const lineSelect = {
  origin: true,
  destination: true,
  quantity: true,
  circuitCount: true,
  monthlyAmount: true,
  note: true,
  phase: { select: { phaseNo: true, effectiveStart: true, effectiveEnd: true, revision: { select: { revisionNo: true, contract: { select: { id: true, contractNo: true, status: true, signedDate: true, startDate: true, endDate: true, customer: { select: { id: true, companyName: true } }, region: { select: { code: true, office: true, sortOrder: true } } } } } } } },
} as const;

/** วงจร (รายการ BANDWIDTH) ตาม id ของรายการในสัญญา — ใช้กับ server action เพื่อผูก port เข้าวงจรนี้ */
export async function lineContext(lineId: string) {
  const l = await db.serviceLineItem.findFirst({ where: { id: lineId, serviceType: "BANDWIDTH" }, select: lineSelect });
  if (!l) return null;
  const k = l.phase.revision.contract;
  return { contractId: k.id, customerId: k.customer.id, origin: l.origin, destination: l.destination };
}

export type CircuitEnd = { role: "ต้นทาง" | "ปลายทาง"; name: string; siteId: string | null };

export type CircuitPort = ContractPort & {
  portCount: number;
  serviceType: BandwidthServiceType | null;
  serviceTypeOther: string | null;
  note: string | null;
  updatedBy: string;
  updatedAt: Date;
};

export async function getCircuit(lineId: string) {
  const l = await db.serviceLineItem.findFirst({ where: { id: lineId, serviceType: "BANDWIDTH" }, select: lineSelect });
  if (!l) return null;
  const rev = l.phase.revision;
  const k = rev.contract;
  const key = circuitKey(l.origin, l.destination);
  const found = await db.bandwidthPort.findMany({
    where: { contractId: k.id, lineOrigin: { not: null } },
    orderBy: [{ device: { site: { name: "asc" } } }, { portNo: "asc" }],
    select: { portNo: true, lineOrigin: true, lineDestination: true, serviceType: true, serviceTypeOther: true, note: true, updatedBy: true, updatedAt: true, device: { select: { id: true, name: true, portCount: true, site: { select: { name: true } } } } },
  });
  const ports: CircuitPort[] = found
    .filter((p) => circuitKey(p.lineOrigin!, p.lineDestination) === key)
    .map((p) => ({ deviceId: p.device.id, deviceName: p.device.name, siteName: p.device.site.name, portCount: p.device.portCount, portNo: p.portNo, serviceType: p.serviceType, serviceTypeOther: p.serviceTypeOther, note: p.note, updatedBy: p.updatedBy, updatedAt: p.updatedAt }));
  const siteMap = await siteKeyMap(db);
  const pointId = pointIdFor(siteMap, l.origin, l.destination) ?? null;
  // ปลายของวงจรที่อุปกรณ์ไปตั้งได้ — siteId = null เมื่อชื่อไม่ตรงสถานที่ใดในระบบ
  const ends: CircuitEnd[] = [{ role: "ต้นทาง", name: l.origin, siteId: siteMap.get(siteKey(l.origin)) ?? null }, ...(l.destination ? [{ role: "ปลายทาง" as const, name: l.destination, siteId: siteMap.get(siteKey(l.destination)) ?? null }] : [])];
  return {
    origin: l.origin,
    destination: l.destination,
    mbps: l.quantity?.toString() ?? null,
    circuitCount: l.circuitCount,
    monthly: D(l.monthlyAmount.toString()).toFixed(2),
    revisionNo: rev.revisionNo,
    note: l.note,
    phase: { no: l.phase.phaseNo, start: l.phase.effectiveStart ? fromDbDate(l.phase.effectiveStart) : null, end: l.phase.effectiveEnd ? fromDbDate(l.phase.effectiveEnd) : null },
    contract: {
      id: k.id,
      contractNo: k.contractNo,
      status: k.status,
      customerId: k.customer.id,
      companyName: k.customer.companyName,
      signedDate: k.signedDate ? fromDbDate(k.signedDate) : null,
      startDate: k.startDate ? fromDbDate(k.startDate) : null,
      endDate: k.endDate ? fromDbDate(k.endDate) : null,
    },
    region: k.region ? { code: k.region.code, office: k.region.office, index: k.region.sortOrder } : null,
    pointId,
    ends,
    ports,
  };
}
export type CircuitDetail = NonNullable<Awaited<ReturnType<typeof getCircuit>>>;

/** อุปกรณ์ทั้งหมด + ผู้ใช้ของแต่ละ port — ใช้วาดตาราง port ในหน้าวงจรและเลือก port ว่างให้วงจร */
export async function loadAssignDevices() {
  const devices = await db.bandwidthDevice.findMany({
    select: {
      id: true,
      name: true,
      kind: true,
      portCount: true,
      siteId: true,
      site: { select: { name: true } },
      ports: { orderBy: { portNo: "asc" }, select: { portNo: true, ownerName: true, ownerCustomer: { select: { companyName: true } }, contract: { select: { contractNo: true } } } },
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
      ports: d.ports.map((p) => ({ portNo: p.portNo, owner: p.ownerCustomer?.companyName ?? p.ownerName ?? "ผู้ใช้งาน", contractNo: p.contract?.contractNo ?? null })),
    }))
    .sort((a, b) => byThai(a.siteName, b.siteName) || byThai(a.name, b.name));
}
export type AssignDevice = Awaited<ReturnType<typeof loadAssignDevices>>[number];
