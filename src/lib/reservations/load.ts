import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ReservationKind, ReservationOrgKind, ReservationStatus } from "@/generated/prisma/enums";
import { db, type DB, type TX } from "@/lib/db";
import type { SegmentFile } from "@/lib/fiber/load";
import { isHeldCore } from "./compute";

/** รายการที่จอง 1 รายการ (core หรือ port) — id = id ของแถว; open = ใบยังถืออยู่ (ไม่มีสัญญา) ยกเลิกจองได้ */
export type ReservationItem = { id: string; label: string; href: string; open: boolean };

/** สัญญาของบริษัทเดียวกันที่ยังรอระบุ core บนเส้นทางที่จองไว้ — href เปิดแผงระบุเลข core พร้อมเลือก core ที่จองไว้ให้ */
export type ReservationSuggestion = { href: string; contractNo: string; pending: number; cores: number[] };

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
  /** กบข./กดส. ยืนยันเมื่อ/โดย (ว่าง = รอยืนยัน) */
  confirmedAt: Date | null;
  /** แผนเชื่อมต่อใช้งาน (ตอนยืนยันการจอง) / วันที่เชื่อมต่อจริง (ตอนกดเชื่อมต่อใช้งาน) */
  connectDate: Date | null;
  connectedAt: Date | null;
  /** วันที่บริษัทเริ่มใช้งาน (ใบ observed) */
  usedSince: Date | null;
  confirmedBy: string | null;
  /** เหตุผลที่ไม่รับ */
  decisionNote: string | null;
  /** พบว่าหน่วยงานภายนอกใช้อยู่แล้ว (ไม่ใช่การจองล่วงหน้า) */
  observed: boolean;
  /** บริษัทใช้โดยไม่อยู่ในกลุ่มที่ต้องทำสัญญา — ไม่ต้องรอผูกสัญญา (+เหตุผล) */
  noContract: boolean;
  noContractReason: string | null;
  contract: { id: string; contractNo: string } | null;
  items: ReservationItem[];
  suggestions: ReservationSuggestion[];
  /** เอกสารแนบของใบจอง (ใหม่ก่อน) */
  files: SegmentFile[];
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
  confirmedAt: true,
  connectDate: true,
  connectedAt: true,
  usedSince: true,
  confirmedBy: true,
  decisionNote: true,
  observed: true,
  noContract: true,
  noContractReason: true,
  contractId: true,
  documents: { orderBy: { uploadedAt: "desc" }, select: { id: true, title: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
  cores: { orderBy: { coreNumber: "asc" }, select: { id: true, coreNumber: true, status: true, reservationId: true, serviceLineItemId: true, segment: { select: { id: true, nodeA: true, nodeB: true } } } },
  ports: { orderBy: { portNo: "asc" }, select: { id: true, portNo: true, contractId: true, device: { select: { id: true, name: true, site: { select: { name: true } } } } } },
} satisfies Prisma.ReservationSelect;

type Raw = Prisma.ReservationGetPayload<{ select: typeof rowSelect }>;

function toRow({ cores, ports, contractId, documents, ...r }: Raw, contractNos: Map<string, string>, suggestions: ReservationSuggestion[]): ReservationRow {
  const items: ReservationItem[] = [
    ...cores.flatMap((c) =>
      c.coreNumber == null ? [] : [{ id: c.id, label: `core ${c.coreNumber} · ${c.segment.nodeA} → ${c.segment.nodeB}`, href: `/fiber/${c.segment.id}`, open: isHeldCore(c) }],
    ),
    ...ports.map((p) => ({ id: p.id, label: `port ${p.portNo} · ${p.device.site.name} · ${p.device.name}`, href: `/bandwidth/devices/${p.device.id}`, open: !p.contractId })),
  ];
  const contractNo = contractId && contractNos.get(contractId);
  return { ...r, contract: contractId && contractNo ? { id: contractId, contractNo } : null, items, suggestions, files: documents };
}

/**
 * ใบจอง Fiber ที่ยังเปิดและเลือกบริษัทเดิมไว้ → หา "รอระบุ" (core ไม่มีเลข) ของสัญญาบริษัทเดียวกันบนเส้นทางเดียวกับ core ที่จอง
 * shortcut: จับคู่ด้วย customerId อย่างเดียว (ใบจองที่พิมพ์ชื่อเองไม่มีคำแนะนำ)
 */
async function lineSuggestions(client: Client, rows: Raw[]): Promise<Map<string, ReservationSuggestion[]>> {
  const out = new Map<string, ReservationSuggestion[]>();
  // เฉพาะใบที่ กบข. ยืนยันแล้ว (core ที่รอยืนยันผูกสัญญาไม่ได้)
  const held = (r: Raw) => r.cores.filter((c) => isHeldCore(c) && c.coreNumber != null);
  const want = rows.filter((r) => r.kind === "FIBER" && r.status === "CONFIRMED" && !r.noContract && r.customerId && held(r).length > 0);
  if (!want.length) return out;
  const pending = await client.coreAssignment.findMany({
    where: {
      coreNumber: null,
      segmentId: { in: [...new Set(want.flatMap((r) => held(r).map((c) => c.segment.id)))] },
      serviceLineItem: { phase: { revision: { contract: { customerId: { in: [...new Set(want.map((r) => r.customerId!))] } } } } },
    },
    select: { segmentId: true, serviceLineItemId: true, serviceLineItem: { select: { phase: { select: { revision: { select: { contract: { select: { contractNo: true, customerId: true } } } } } } } } },
  });
  const lines = new Map<string, { segmentId: string; contractNo: string; customerId: string; pending: number }>();
  for (const a of pending) {
    const k = a.serviceLineItem!.phase.revision.contract;
    const line = lines.get(a.serviceLineItemId!) ?? { segmentId: a.segmentId, contractNo: k.contractNo, customerId: k.customerId, pending: 0 };
    line.pending++;
    lines.set(a.serviceLineItemId!, line);
  }
  for (const r of want) {
    const list: ReservationSuggestion[] = [];
    for (const [lineItemId, l] of lines) {
      if (l.customerId !== r.customerId) continue;
      const cores = held(r)
        .filter((c) => c.segment.id === l.segmentId)
        .map((c) => c.coreNumber!)
        .slice(0, l.pending);
      if (cores.length) list.push({ href: `/fiber/${l.segmentId}?assign=${lineItemId}&cores=${cores.join(",")}`, contractNo: l.contractNo, pending: l.pending, cores });
    }
    if (list.length) out.set(r.id, list);
  }
  return out;
}

/** เลขสัญญาอ่านแยกอีก query — ใส่ relation to-one ร่วมกับ cores/ports ทำให้ Prisma ยิง query ซ้อนบน client เดียวใน transaction (pg เตือน deprecation) */
async function find(client: Client, where: Prisma.ReservationWhereInput): Promise<ReservationRow[]> {
  const rows = await client.reservation.findMany({ where, orderBy: { createdAt: "desc" }, select: rowSelect });
  const ids = [...new Set(rows.flatMap((r) => (r.contractId ? [r.contractId] : [])))];
  const contracts = ids.length ? await client.contract.findMany({ where: { id: { in: ids } }, select: { id: true, contractNo: true } }) : [];
  const contractNos = new Map(contracts.map((k) => [k.id, k.contractNo]));
  const suggestions = await lineSuggestions(client, rows);
  return rows.map((r) => toRow(r, contractNos, suggestions.get(r.id) ?? []));
}

/** การจองทั้งหมดของฝั่งนั้น (ทุกสถานะ ใหม่ก่อน) */
export const listReservations = (kind: ReservationKind, client: Client = db) => find(client, { kind });

/** การจองที่มี core ในเส้นทางนี้ (ทุกสถานะ — หน้าเส้นทางกรองเอง) */
export const reservationsOfSegment = (segmentId: string, client: Client = db) => find(client, { cores: { some: { segmentId } } });

/** การจองที่ยังถือ port ในอุปกรณ์นี้ (รอยืนยัน / ยืนยันแล้วรอผูกสัญญา) */
export const reservationsOfDevice = (deviceId: string, client: Client = db) => find(client, { status: { in: ["OPEN", "CONFIRMED"] }, ports: { some: { deviceId } } });

/** การจองที่ยังถือ port บนเส้นทาง Bandwidth นี้ หรือบนอุปกรณ์ที่แสดงในหน้าเส้นทาง (รอยืนยัน / ยืนยันแล้วรอผูกสัญญา) */
export const reservationsOfRoute = (routeId: string, deviceIds: string[], client: Client = db) => find(client, { status: { in: ["OPEN", "CONFIRMED"] }, ports: { some: { OR: [{ routeId }, { deviceId: { in: deviceIds } }] } } });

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
    // เฉพาะใบที่ กบข. ยืนยันแล้ว (port ที่รอยืนยันผูกสัญญาไม่ได้)
    where: { contractId: null, reservation: { confirmedAt: { not: null } } },
    select: { deviceId: true, portNo: true, device: { select: { name: true, site: { select: { name: true } } } }, reservation: { select: { id: true, orgName: true, customerId: true } } },
  });
  return rows
    .map((p) => ({ deviceId: p.deviceId, portNo: p.portNo, deviceName: p.device.name, siteName: p.device.site.name, reservationId: p.reservation!.id, orgName: p.reservation!.orgName, customerId: p.reservation!.customerId }))
    .sort((a, b) => byThai(a.siteName, b.siteName) || byThai(a.deviceName, b.deviceName) || a.portNo - b.portNo);
}
