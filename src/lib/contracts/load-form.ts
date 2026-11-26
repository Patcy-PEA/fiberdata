import "server-only";
import { fromDbDate, type RevisionInput } from "@/lib/billing";
import type { RegionRef } from "@/lib/customers/compute";
import { loadLocationOptions, type LocationOptions } from "@/lib/customers/load";
import { db } from "@/lib/db";
import type { RouteLite } from "@/lib/ducts/compute";
import { loadRouteLites } from "@/lib/ducts/load";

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
  /** จุดท่อร้อยสายในทะเบียน (ไว้จับคู่รายการ CONDUIT) */
  ductRoutes: RouteLite[];
  customers: { id: string; companyName: string; regionId: string | null }[];
  regions: (RegionRef & { id: string })[];
  segments: SegmentOption[];
  /** ชื่อจุดที่เคยใช้ (ต้นทาง/ปลายทางของช่วงสายและรายการบริการ) — ใช้เป็นคำแนะนำตอนพิมพ์ */
  points: string[];
  /** เขต/จังหวัดสำหรับแผงเพิ่มคู่สัญญาใหม่ (ชุดเดียวกับหน้าคู่สัญญา) */
  locations: LocationOptions;
};

export async function loadContractFormOptions(): Promise<ContractFormOptions> {
  const [customers, regions, segments, lineEnds, locations, ductRoutes] = await Promise.all([
    db.customer.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true, regionId: true } }),
    db.region.findMany({ orderBy: { sortOrder: "asc" } }),
    db.fiberSegment.findMany({
      where: { deletedAt: null },
      orderBy: [{ nodeA: "asc" }, { nodeB: "asc" }],
      include: { region: { select: { code: true } }, _count: { select: { coreAssignments: { where: { status: "FREE" } } } } },
    }),
    db.serviceLineItem.findMany({ select: { origin: true, destination: true } }),
    loadLocationOptions(),
    loadRouteLites(),
  ]);
  const points = new Set<string>();
  const add = (v: string | null) => {
    const t = v?.trim();
    if (t) points.add(t);
  };
  for (const s of segments) {
    add(s.nodeA);
    add(s.nodeB);
  }
  for (const r of ductRoutes) {
    add(r.origin);
    add(r.destination);
  }
  for (const l of lineEnds) {
    add(l.origin);
    add(l.destination);
  }
  return {
    ductRoutes,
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
    points: [...points].sort((a, b) => a.localeCompare(b, "th")),
    locations,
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
