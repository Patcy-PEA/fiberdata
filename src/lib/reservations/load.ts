import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ReservationKind, ReservationOrgKind, ReservationStatus } from "@/generated/prisma/enums";
import { db, type DB, type TX } from "@/lib/db";

/** รายการที่จอง 1 รายการ (core หรือ port) — id = id ของแถว CoreAssignment / BandwidthPort (ใช้ปล่อยรายการ) */
export type ReservationItem = { id: string; label: string; href: string; open: boolean };

export type ReservationRow = {
  id: string;
  kind: ReservationKind;
  status: ReservationStatus;
  orgKind: ReservationOrgKind;
  orgName: string;
  customerId: string | null;
  requesterName: string;
  phone: string | null;
  reason: string;
  createdAt: Date;
  createdBy: string;
  contract: { id: string; contractNo: string } | null;
  items: ReservationItem[];
};

type Client = TX | DB;

const rowSelect = {
  id: true,
  kind: true,
  status: true,
  orgKind: true,
  orgName: true,
  customerId: true,
  requesterName: true,
  phone: true,
  reason: true,
  createdAt: true,
  createdBy: true,
  contractId: true,
  cores: { orderBy: { coreNumber: "asc" }, select: { id: true, coreNumber: true, status: true, segment: { select: { id: true, nodeA: true, nodeB: true } } } },
  ports: { orderBy: { portNo: "asc" }, select: { id: true, portNo: true, contractId: true, device: { select: { id: true, name: true, site: { select: { name: true } } } } } },
} satisfies Prisma.ReservationSelect;

type Raw = Prisma.ReservationGetPayload<{ select: typeof rowSelect }>;

function toRow({ cores, ports, contractId, ...r }: Raw, contractNos: Map<string, string>): ReservationRow {
  const items: ReservationItem[] = [
    ...cores.flatMap((c) =>
      c.coreNumber == null ? [] : [{ id: c.id, label: `core ${c.coreNumber} · ${c.segment.nodeA} → ${c.segment.nodeB}`, href: `/fiber/${c.segment.id}`, open: c.status === "RESERVED" }],
    ),
    ...ports.map((p) => ({ id: p.id, label: `port ${p.portNo} · ${p.device.site.name} · ${p.device.name}`, href: `/bandwidth/devices/${p.device.id}`, open: !p.contractId })),
  ];
  const contractNo = contractId && contractNos.get(contractId);
  return { ...r, contract: contractId && contractNo ? { id: contractId, contractNo } : null, items };
}

/** เลขสัญญาอ่านแยกอีก query — ใส่ relation to-one ร่วมกับ cores/ports ทำให้ Prisma ยิง query ซ้อนบน client เดียวใน transaction (pg เตือน deprecation) */
async function find(client: Client, where: Prisma.ReservationWhereInput): Promise<ReservationRow[]> {
  const rows = await client.reservation.findMany({ where, orderBy: { createdAt: "desc" }, select: rowSelect });
  const ids = [...new Set(rows.flatMap((r) => (r.contractId ? [r.contractId] : [])))];
  const contracts = ids.length ? await client.contract.findMany({ where: { id: { in: ids } }, select: { id: true, contractNo: true } }) : [];
  const contractNos = new Map(contracts.map((k) => [k.id, k.contractNo]));
  return rows.map((r) => toRow(r, contractNos));
}

/** การจองทั้งหมดของฝั่งนั้น (ทุกสถานะ ใหม่ก่อน) */
export const listReservations = (kind: ReservationKind, client: Client = db) => find(client, { kind });

/** การจองที่มี core ในเส้นทางนี้ (ทุกสถานะ — หน้าเส้นทางกรองเอง) */
export const reservationsOfSegment = (segmentId: string, client: Client = db) => find(client, { cores: { some: { segmentId } } });

/** การจองที่ยังเปิดและมี port ในอุปกรณ์นี้ */
export const reservationsOfDevice = (deviceId: string, client: Client = db) => find(client, { status: "OPEN", ports: { some: { deviceId } } });

const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

/** ตัวเลือกในฟอร์มจอง */
export async function loadReservationOptions(client: Client = db): Promise<{ customers: { id: string; companyName: string }[] }> {
  const customers = await client.customer.findMany({ select: { id: true, companyName: true } });
  return { customers: customers.sort((a, b) => byThai(a.companyName, b.companyName)) };
}

export type ReservedPort = { deviceId: string; portNo: number; deviceName: string; siteName: string; reservationId: string; orgName: string; customerId: string | null };

/** port ที่จองไว้และยังไม่ผูกสัญญา (ทุกอุปกรณ์) — ให้หน้าวงจรเลือก "ใช้ port ที่จองไว้" */
export async function loadOpenReservedPorts(client: Client = db): Promise<ReservedPort[]> {
  const rows = await client.bandwidthPort.findMany({
    where: { reservationId: { not: null }, contractId: null },
    select: { deviceId: true, portNo: true, device: { select: { name: true, site: { select: { name: true } } } }, reservation: { select: { id: true, orgName: true, customerId: true } } },
  });
  return rows
    .map((p) => ({ deviceId: p.deviceId, portNo: p.portNo, deviceName: p.device.name, siteName: p.device.site.name, reservationId: p.reservation!.id, orgName: p.reservation!.orgName, customerId: p.reservation!.customerId }))
    .sort((a, b) => byThai(a.siteName, b.siteName) || byThai(a.deviceName, b.deviceName) || a.portNo - b.portNo);
}
