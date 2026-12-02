import "server-only";
import type { ContractStatus, GuaranteeType, RevisionType, ServiceType } from "@/generated/prisma/enums";
import { fromDbDate } from "@/lib/billing";
import { currentMonthly, type RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { displayStatus, type DisplayStatus } from "./compute";

export type LineItemRow = {
  id: string;
  lineNo: number;
  serviceType: ServiceType;
  cableType: string | null;
  origin: string;
  destination: string | null;
  quantity: string | null;
  quantityUnit: string | null;
  circuitCount: number | null;
  coreNumbers: number[];
  distanceKm: string | null;
  rate: string | null;
  monthlyAmount: string;
  shareRatio: string | null;
  /** บริษัทที่ใช้ร่วมของแถวนี้ (เรียงตามชื่อ) */
  sharedWith: { id: string; companyName: string }[];
  fiberSegmentId: string | null;
  /** จุดท่อของรายการ CONDUIT */
  conduitRouteId?: string | null;
  /** เส้นทางในทะเบียนของรายการ BANDWIDTH */
  bandwidthRouteId?: string | null;
  /** สถานที่ของรายการบริการ SITE (ผูกจากชื่อสถานที่ตอนบันทึกสัญญา) */
  siteId?: string | null;
  note: string | null;
  /** core ที่ผูกกับรายการนี้: เลขที่ระบุแล้ว (เรียง) + จำนวนที่ยังรอระบุ */
  cores: { numbered: number[]; pending: number };
};

export type PhaseRow = { id: string; phaseNo: number; effectiveStart: string | null; effectiveEnd: string | null; monthlyTotal: string; lineItems: LineItemRow[] };

/** validTo = null → ไม่มีวันหมดอายุ */
export type GuaranteeRow = { id: string; type: GuaranteeType; amount: string; validFrom: string; validTo: string | null; note: string | null; /** ไฟล์รายละเอียดของรายการนี้ */ files: { id: string; fileName: string; key: string }[] };

export type RevisionRow = {
  id: string;
  revisionNo: number;
  revisionType: RevisionType;
  signedDate: string | null;
  documentRefs: string[];
  totalContractValue: string | null;
  guaranteeAmount: string | null;
  /** รายการหลักประกัน (เรียงตามวันสิ้นสุด) — สัญญาเก่าอาจไม่มี มีแต่ยอดรวม guaranteeAmount */
  guarantees: GuaranteeRow[];
  note: string | null;
  /** รวมบริษัทที่ใช้ร่วมของทุกแถวในฉบับนี้ (RevisionSharePartner) */
  sharedWith: { id: string; companyName: string }[];
  phases: PhaseRow[];
};

export type CoreRow = { coreNumber: number | null; status: string };

export type SegmentUse = {
  id: string;
  nodeA: string;
  nodeB: string;
  cableType: string | null;
  fiberStandard: string | null;
  distanceKm: string;
  totalCores: number;
  region: RegionRef | null;
  /** จำนวน core ที่สัญญาใช้ (ระยะที่มากที่สุดของ revision ล่าสุด) */
  cores: number;
  /** หมายเลข core ตามที่ระบุในสัญญา */
  coreNumbers: number[];
  /** สถานะ core จริงที่ผูกกับรายการบริการของสัญญานี้ */
  assignments: CoreRow[];
};

export type DocumentRow = {
  id: string;
  kind: string;
  annexNo: number | null;
  title: string | null;
  fileName: string;
  uploadedBy: string;
  uploadedAt: Date;
  revisionNo: number | null;
  mimeType: string | null;
  sizeBytes: number | null;
  revisionId: string | null;
};

export type HistoryRow = { id: string; actor: string; role: string; entity: string; field: string | null; oldValue: unknown; newValue: unknown; reason: string | null; at: Date };

export type ContactRow = { id: string; name: string; role: string; phone: string | null; email: string | null };

export type ContractDetail = {
  id: string;
  contractNo: string;
  customer: { id: string; companyName: string; contacts: ContactRow[] };
  signedDate: string | null;
  startDate: string | null;
  endDate: string | null;
  autoRenewYears: number;
  guaranteeAmount: string | null;
  guaranteeType: GuaranteeType | null;
  status: ContractStatus;
  /** ยกเลิกมีผลตั้งแต่ (สถานะยกเลิก) */
  cancelledFrom: string | null;
  cancelRef: string | null;
  displayStatus: DisplayStatus;
  paymentDays: number;
  lateInterestRate: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
  regions: RegionRef[];
  /** ค่าบริการต่อเดือน ณ วันนี้ของ revision ล่าสุด */
  monthlyTotal: string | null;
  /** เรียงจากครั้งล่าสุด → ต้นฉบับ */
  revisions: RevisionRow[];
  segments: SegmentUse[];
  documents: DocumentRow[];
  history: HistoryRow[];
};

const todayIso = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const iso = (d: Date | null) => (d ? fromDbDate(d) : null);
const str = (v: { toString(): string } | null) => (v == null ? null : v.toString());

export async function getContract(id: string, now: Date = new Date()): Promise<ContractDetail | null> {
  const today = todayIso(now);
  const k = await db.contract.findUnique({
    where: { id },
    include: {
      region: true,
      customer: {
        select: {
          id: true,
          companyName: true,
          contacts: { orderBy: [{ role: "asc" }, { name: "asc" }], select: { id: true, name: true, role: true, phone: true, email: true } },
        },
      },
      revisions: {
        orderBy: { revisionNo: "desc" },
        include: {
          guarantees: { orderBy: [{ validTo: "asc" }, { validFrom: "asc" }], include: { documents: { select: { id: true, fileName: true, fileKey: true }, orderBy: { uploadedAt: "asc" } } } },
          sharePartners: { select: { customer: { select: { id: true, companyName: true } } }, orderBy: { customer: { companyName: "asc" } } },
          phases: {
            orderBy: { phaseNo: "asc" },
            include: {
              lineItems: {
                orderBy: { lineNo: "asc" },
                include: {
                  fiberSegment: { include: { region: true } },
                  sharePartners: { select: { customer: { select: { id: true, companyName: true } } } },
                  coreAssignments: { select: { coreNumber: true, status: true }, orderBy: { coreNumber: "asc" } },
                },
              },
            },
          },
        },
      },
      documents: { orderBy: { uploadedAt: "desc" }, include: { revision: { select: { revisionNo: true } } } },
      ductBookings: { select: { route: { select: { region: true } } } },
    },
  });
  if (!k) return null;

  const regions = new Map<string, RegionRef>();
  if (k.region) regions.set(k.region.code, regionRef(k.region));
  for (const b of k.ductBookings) {
    const r = b.route.region;
    if (r) regions.set(r.code, regionRef(r));
  }

  // ช่วงสายตามรายการบริการของ revision ล่าสุด — ช่วงเดียวกันอยู่หลายระยะได้ → นับ core ของระยะที่มากที่สุด
  const latest = k.revisions[0];
  const segments = new Map<string, SegmentUse>();
  const seenAssign = new Set<string>();
  for (const p of latest?.phases ?? []) {
    const perPhase = new Map<string, number>();
    for (const li of p.lineItems) {
      const s = li.fiberSegment;
      if (!s) continue;
      const region = s.region ? regionRef(s.region) : null;
      if (region) regions.set(region.code, region);
      const row =
        segments.get(s.id) ??
        ({
          id: s.id,
          nodeA: s.nodeA,
          nodeB: s.nodeB,
          cableType: s.cableType,
          fiberStandard: s.fiberStandard,
          distanceKm: s.distanceKm.toString(),
          totalCores: s.totalCores,
          region,
          cores: 0,
          coreNumbers: [],
          assignments: [],
        } satisfies SegmentUse);
      for (const n of li.coreNumbers) if (!row.coreNumbers.includes(n)) row.coreNumbers.push(n);
      for (const a of li.coreAssignments) {
        const key = `${s.id}:${a.coreNumber ?? `p${row.assignments.length}`}:${a.status}`;
        if (a.coreNumber != null && seenAssign.has(key)) continue;
        seenAssign.add(key);
        row.assignments.push({ coreNumber: a.coreNumber, status: a.status });
      }
      segments.set(s.id, row);
      if (li.quantityUnit === "CORE" && li.quantity) perPhase.set(s.id, (perPhase.get(s.id) ?? 0) + Number(li.quantity));
    }
    for (const [sid, n] of perPhase) {
      const row = segments.get(sid)!;
      row.cores = Math.max(row.cores, n);
    }
  }
  for (const s of segments.values()) s.coreNumbers.sort((a, b) => a - b);

  // ประวัติ: ตัวสัญญา + revision / ระยะ / รายการบริการทั้งหมดของสัญญานี้
  const groups: [string, string[]][] = [
    ["Contract", [k.id]],
    ["ContractRevision", k.revisions.map((r) => r.id)],
    ["RevisionPhase", k.revisions.flatMap((r) => r.phases.map((p) => p.id))],
    ["ServiceLineItem", k.revisions.flatMap((r) => r.phases.flatMap((p) => p.lineItems.map((l) => l.id)))],
  ];
  const history = await db.auditLog.findMany({
    where: {
      OR: [
        ...groups.filter(([, xs]) => xs.length).map(([entity, xs]) => ({ entity, entityId: { in: xs } })),
        // เอกสาร: ใช้ contractId ในค่าที่บันทึก — เอกสารที่ลบแล้วไม่อยู่ใน k.documents แต่ยังต้องเห็นในประวัติ
        { entity: "Document", newValue: { path: ["contractId"], equals: k.id } },
        { entity: "Document", oldValue: { path: ["contractId"], equals: k.id } },
      ],
    },
    orderBy: { at: "desc" },
    take: 50,
  });

  const endDate = iso(k.endDate);
  return {
    id: k.id,
    contractNo: k.contractNo,
    customer: k.customer,
    signedDate: iso(k.signedDate),
    startDate: iso(k.startDate),
    endDate,
    autoRenewYears: k.autoRenewYears,
    guaranteeAmount: str(k.guaranteeAmount),
    guaranteeType: k.guaranteeType,
    status: k.status,
    cancelledFrom: iso(k.cancelledFrom),
    cancelRef: k.cancelRef,
    displayStatus: displayStatus(k.status),
    paymentDays: k.paymentDays,
    lateInterestRate: k.lateInterestRate.toString(),
    note: k.note,
    createdAt: k.createdAt,
    updatedAt: k.updatedAt,
    regions: [...regions.values()].sort((a, b) => a.index - b.index),
    monthlyTotal: latest ? currentMonthly(latest.phases, today) : null,
    revisions: k.revisions.map((r) => ({
      id: r.id,
      revisionNo: r.revisionNo,
      revisionType: r.revisionType,
      signedDate: iso(r.signedDate),
      documentRefs: r.documentRefs,
      totalContractValue: str(r.totalContractValue),
      guaranteeAmount: str(r.guaranteeAmount),
      guarantees: r.guarantees.map((g) => ({ id: g.id, type: g.type, amount: g.amount.toString(), validFrom: iso(g.validFrom)!, validTo: iso(g.validTo), note: g.note, files: g.documents.map((d) => ({ id: d.id, fileName: d.fileName, key: d.fileKey })) })),
      note: r.note,
      sharedWith: r.sharePartners.map((x) => x.customer),
      phases: r.phases.map((p) => ({
        id: p.id,
        phaseNo: p.phaseNo,
        effectiveStart: iso(p.effectiveStart),
        effectiveEnd: iso(p.effectiveEnd),
        monthlyTotal: p.monthlyTotal.toString(),
        lineItems: p.lineItems.map((l) => ({
          id: l.id,
          lineNo: l.lineNo,
          serviceType: l.serviceType,
          cableType: l.cableType,
          origin: l.origin,
          destination: l.destination,
          quantity: str(l.quantity),
          quantityUnit: l.quantityUnit,
          circuitCount: l.circuitCount,
          coreNumbers: l.coreNumbers,
          distanceKm: str(l.distanceKm),
          rate: str(l.rate),
          monthlyAmount: l.monthlyAmount.toString(),
          shareRatio: str(l.shareRatio),
          sharedWith: l.sharePartners.map((x) => x.customer).sort((a, b) => a.companyName.localeCompare(b.companyName, "th")),
          fiberSegmentId: l.fiberSegmentId,
          conduitRouteId: l.conduitRouteId,
          bandwidthRouteId: l.bandwidthRouteId,
          siteId: l.siteId,
          note: l.note,
          cores: {
            numbered: l.coreAssignments.flatMap((a) => (a.coreNumber == null ? [] : [a.coreNumber])).sort((a, b) => a - b),
            pending: l.coreAssignments.filter((a) => a.coreNumber == null).length,
          },
        })),
      })),
    })),
    segments: [...segments.values()].sort((a, b) => (a.region?.index ?? 99) - (b.region?.index ?? 99) || a.nodeA.localeCompare(b.nodeA, "th")),
    documents: k.documents.map((d) => ({
      id: d.id,
      kind: d.kind,
      annexNo: d.annexNo,
      title: d.title,
      fileName: d.fileName,
      uploadedBy: d.uploadedBy,
      uploadedAt: d.uploadedAt,
      revisionNo: d.revision?.revisionNo ?? null,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      revisionId: d.revisionId,
    })),
    history: history.map((h) => ({ id: h.id.toString(), actor: h.actor, role: h.role, entity: h.entity, field: h.field, oldValue: h.oldValue, newValue: h.newValue, reason: h.reason, at: h.at })),
  };
}
