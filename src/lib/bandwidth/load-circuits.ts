import "server-only";
import type { ContractStatus } from "@/generated/prisma/enums";
import { D, fromDbDate } from "@/lib/billing";
import { effectivePhaseIndex } from "@/lib/contracts/cores";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { pointIdFor, siteKeyMap } from "./circuits";
import type { ContractPort } from "./load";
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
