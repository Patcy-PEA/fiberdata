import "server-only";
import { db } from "@/lib/db";
import type { RevisionType } from "@/generated/prisma/enums";
import { D } from "@/lib/billing";
import type { SegmentFile } from "@/lib/fiber/load";
import type { DocInput } from "./document";
import type { QuotationPhaseLike } from "./to-contract";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export type QuotationListItem = {
  id: string;
  customerId: string;
  companyName: string;
  letterNo: string | null;
  letterDate: string | null;
  /** ยอดต่อเดือนของระยะสุดท้าย */
  monthlyTotal: string;
  phaseCount: number;
  contractId: string | null;
  contractNo: string | null;
  revisionType: RevisionType;
  /** สัญญาเดิมที่เสนอแก้ไข (ประเภทไม่ใช่สัญญาใหม่) */
  baseContractNo: string | null;
  /** จัดทำเป็นอะไร: "สัญญาใหม่" / "ข้อตกลงแก้ไข ครั้งที่ N" / "เอกสารแนบท้าย ครั้งที่ N" */
  docTitle: string;
  /** เลขสัญญาที่เกี่ยวข้อง (สัญญาที่สร้างจากใบเสนอ หรือสัญญาเดิมที่แก้ไข) */
  docContractNo: string | null;
  /** จัดทำแล้วหรือยัง (สัญญาใหม่: สร้างสัญญาแล้ว; ข้อตกลง/แนบท้าย: มีครั้งที่นั้นในสัญญาเดิมแล้ว) */
  made: boolean;
  /** วันที่มีผล (ระยะแรก) – วันสิ้นสุด (ระยะสุดท้าย) ตามใบเสนอ */
  effectiveStart: string | null;
  effectiveEnd: string | null;
  signedDate: string | null;
  startDate: string | null;
  endDate: string | null;
  updatedAt: Date;
};

export async function loadQuotations(where: { customerId?: string } = {}): Promise<QuotationListItem[]> {
  const rows = await db.quotation.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      customerId: true,
      letterNo: true,
      letterDate: true,
      contractId: true,
      revisionType: true,
      createdAt: true,
      updatedAt: true,
      baseContractId: true,
      baseContract: { select: { contractNo: true, revisions: { select: { revisionNo: true, createdAt: true } } } },
      customer: { select: { companyName: true } },
      contract: { select: { contractNo: true, signedDate: true, startDate: true, endDate: true } },
      phases: { orderBy: { phaseNo: "asc" }, select: { monthlyTotal: true, effectiveStart: true, effectiveEnd: true } },
    },
  });
  return rows.map((r) => {
    // ครั้งที่ที่เสนอ = ต่อจากครั้งล่าสุดของสัญญาเดิม ณ วันที่ทำใบเสนอ; ถ้ามีครั้งนั้นในสัญญาแล้ว = จัดทำแล้ว
    const before = (r.baseContract?.revisions ?? []).filter((v) => v.createdAt <= r.createdAt).map((v) => v.revisionNo);
    const no = before.length ? Math.max(...before) + 1 : 1;
    const isNew = r.revisionType === "ORIGINAL";
    const made = isNew ? !!r.contractId : (r.baseContract?.revisions ?? []).some((v) => v.revisionNo === no);
    return {
    id: r.id,
    customerId: r.customerId,
    companyName: r.customer.companyName,
    letterNo: r.letterNo,
    letterDate: iso(r.letterDate),
    monthlyTotal: D(r.phases.at(-1)?.monthlyTotal ?? 0).toFixed(2),
    phaseCount: r.phases.length,
    contractId: r.contractId,
    contractNo: r.contract?.contractNo ?? null,
    revisionType: r.revisionType,
    baseContractNo: r.baseContract?.contractNo ?? null,
    docTitle: isNew ? "สัญญาใหม่" : `${r.revisionType === "AMENDMENT" ? "ข้อตกลงแก้ไข" : "เอกสารแนบท้าย"} ครั้งที่ ${no}`,
    docContractNo: isNew ? (r.contract?.contractNo ?? null) : (r.baseContract?.contractNo ?? null),
    made,
    effectiveStart: iso(r.phases[0]?.effectiveStart ?? null),
    effectiveEnd: iso(r.phases.at(-1)?.effectiveEnd ?? null),
    signedDate: iso(r.contract?.signedDate ?? null),
    startDate: iso(r.contract?.startDate ?? null),
    endDate: iso(r.contract?.endDate ?? null),
    updatedAt: r.updatedAt,
    };
  });
}

export type QuotationDetail = DocInput & {
  id: string;
  customerId: string;
  companyName: string;
  letterNo: string | null;
  letterDate: string | null;
  contractId: string | null;
  contractNo: string | null;
  revisionType: RevisionType;
  baseContractId: string | null;
  baseContractNo: string | null;
  /** วันสิ้นสุดสัญญา (สัญญาใหม่) */
  contractEnd: string | null;
  phases: (DocInput["phases"][number] & QuotationPhaseLike)[];
  /** id → ชื่อบริษัทที่ใช้ร่วม */
  partnerNames: Record<string, string>;
  files: SegmentFile[];
};

export async function loadQuotation(id: string): Promise<QuotationDetail | null> {
  const q = await db.quotation.findUnique({
    where: { id },
    include: {
      customer: { select: { companyName: true } },
      contract: { select: { contractNo: true } },
      baseContract: { select: { contractNo: true } },
      documents: { orderBy: { uploadedAt: "asc" }, select: { id: true, title: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
      phases: { orderBy: { phaseNo: "asc" }, include: { lines: { orderBy: { lineNo: "asc" } } } },
    },
  });
  if (!q) return null;
  const ids = [...new Set(q.phases.flatMap((p) => p.lines.flatMap((l) => l.sharedWith)))];
  const partners = await db.customer.findMany({ where: { id: { in: ids } }, select: { id: true, companyName: true } });
  return {
    id: q.id,
    customerId: q.customerId,
    companyName: q.customer.companyName,
    letterNo: q.letterNo,
    letterDate: iso(q.letterDate),
    enclosureNo: q.enclosureNo,
    note: q.note,
    contractId: q.contractId,
    contractNo: q.contract?.contractNo ?? null,
    revisionType: q.revisionType,
    baseContractId: q.baseContractId,
    baseContractNo: q.baseContract?.contractNo ?? null,
    contractEnd: iso(q.contractEnd),
    files: q.documents,
    partnerNames: Object.fromEntries(partners.map((p) => [p.id, p.companyName])),
    phases: q.phases.map((p) => ({
      effectiveStart: iso(p.effectiveStart),
      effectiveEnd: iso(p.effectiveEnd),
      monthlyTotal: p.monthlyTotal.toString(),
      sectionNotes: (p.sectionNotes ?? {}) as Record<string, string>,
      lines: p.lines.map((l) => ({
        serviceType: l.serviceType,
        cableType: l.cableType,
        origin: l.origin,
        destination: l.destination,
        quantity: l.quantity.toString(),
        circuitCount: l.circuitCount,
        distanceKm: l.distanceKm?.toString() ?? null,
        rate: l.rate?.toString() ?? null,
        monthlyAmount: l.monthlyAmount.toString(),
        manualAmount: l.manualAmount?.toString() ?? null,
        sharedWith: l.sharedWith,
        fiberSegmentId: l.fiberSegmentId,
        conduitRouteId: l.conduitRouteId,
        bandwidthRouteId: l.bandwidthRouteId,
        note: l.note,
      })),
    })),
  };
}
