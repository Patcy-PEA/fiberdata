import "server-only";
import { fromDbDate, type RevisionInput } from "@/lib/billing";
import type { RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";

export type SegmentOption = {
  id: string;
  nodeA: string;
  nodeB: string;
  cableType: string | null;
  distanceKm: string;
  totalCores: number;
  regionCode: string | null;
  /** core ว่าง (FREE) ตอนนี้ — ช่วยตัดสินใจตอนเลือก */
  freeCores: number;
};

export type ContractFormOptions = {
  customers: { id: string; companyName: string }[];
  regions: (RegionRef & { id: string })[];
  segments: SegmentOption[];
};

export async function loadContractFormOptions(): Promise<ContractFormOptions> {
  const [customers, regions, segments] = await Promise.all([
    db.customer.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
    db.region.findMany({ orderBy: { sortOrder: "asc" } }),
    db.fiberSegment.findMany({
      orderBy: [{ nodeA: "asc" }, { nodeB: "asc" }],
      include: { region: { select: { code: true } }, _count: { select: { coreAssignments: { where: { status: "FREE" } } } } },
    }),
  ]);
  return {
    customers,
    regions: regions.map((r) => ({ id: r.id, code: r.code, office: r.office, index: r.sortOrder })),
    segments: segments.map((s) => ({
      id: s.id,
      nodeA: s.nodeA,
      nodeB: s.nodeB,
      cableType: s.cableType,
      distanceKm: s.distanceKm.toString(),
      totalCores: s.totalCores,
      regionCode: s.region?.code ?? null,
      freeCores: s._count.coreAssignments,
    })),
  };
}

/** revision เดิมของสัญญา (สำหรับคำนวณมูลค่าทั้งสัญญาสดในฟอร์มแก้ไข) */
export async function loadRevisionInputs(contractId: string): Promise<RevisionInput[]> {
  const revs = await db.contractRevision.findMany({
    where: { contractId },
    select: { revisionNo: true, phases: { select: { phaseNo: true, effectiveStart: true, effectiveEnd: true, monthlyTotal: true } } },
  });
  return revs.map((r) => ({
    revisionNo: r.revisionNo,
    phases: r.phases.map((p) => ({
      phaseNo: p.phaseNo,
      effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : null,
      effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : null,
      monthlyTotal: p.monthlyTotal.toString(),
    })),
  }));
}
