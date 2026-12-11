import "server-only";
import { fromDbDate, type RevisionInput } from "@/lib/billing";
import type { RegionRef } from "@/lib/customers/compute";
import { loadLocationOptions, type LocationOptions } from "@/lib/customers/load";
import { db } from "@/lib/db";
import type { RouteLite as BandwidthRouteLite } from "@/lib/bandwidth/route-key";
import type { RouteLite } from "@/lib/ducts/compute";
import type { SegmentFormOptions } from "@/lib/fiber/load";
import { loadRouteLites } from "@/lib/ducts/load";
import { loadSiteFormOptions } from "@/lib/sites/load";
import { isPlaceholderSite } from "@/lib/sites/validate";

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
  /** เส้นทาง Bandwidth ในทะเบียน (ไว้จับคู่รายการ BANDWIDTH) */
  bandwidthRoutes: BandwidthRouteLite[];
  customers: { id: string; companyName: string; regionIds: string[] }[];
  regions: (RegionRef & { id: string })[];
  segments: SegmentOption[];
  /** ชื่อจุดที่เคยใช้ (ต้นทาง/ปลายทางของช่วงสายและรายการบริการ) — ใช้เป็นคำแนะนำตอนพิมพ์ */
  points: string[];
  /** เขต/จังหวัดสำหรับแผงเพิ่มบริษัทใหม่ (ชุดเดียวกับหน้าบริษัท) */
  locations: LocationOptions;
  /** เขต/จังหวัดสำหรับแผงเพิ่มสถานที่ (ชุดเดียวกับหน้าสถานที่) */
  siteOptions: SegmentFormOptions;
  /** ชื่อสถานที่ในทะเบียนสถานที่ (ชื่อหลัก + ชื่ออื่น) — ใช้กับรายการหมวด "สถานที่" โดยเฉพาะ */
  siteNames: string[];
};

export async function loadContractFormOptions(): Promise<ContractFormOptions> {
  const [customers, regions, segments, lineEnds, locations, ductRoutes, bandwidthRoutes, sites, siteOptions] = await Promise.all([
    db.customer.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true, regions: { select: { id: true } } } }),
    db.region.findMany({ orderBy: { sortOrder: "asc" } }),
    db.fiberSegment.findMany({
      where: { deletedAt: null },
      orderBy: [{ nodeA: "asc" }, { nodeB: "asc" }],
      include: { region: { select: { code: true } }, _count: { select: { coreAssignments: { where: { status: "FREE" } } } } },
    }),
    db.serviceLineItem.findMany({ select: { origin: true, destination: true } }),
    loadLocationOptions(),
    loadRouteLites(),
    db.bandwidthRoute.findMany({ where: { deletedAt: null }, orderBy: [{ origin: "asc" }, { destination: "asc" }], select: { id: true, origin: true, destination: true, region: { select: { code: true } } } }),
    db.site.findMany({ where: { deletedAt: null }, select: { name: true, aliases: { select: { name: true } } } }),
    loadSiteFormOptions(),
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
  for (const r of bandwidthRoutes) {
    add(r.origin);
    add(r.destination);
  }
  for (const l of lineEnds) {
    add(l.origin);
    add(l.destination);
  }
  // สถานที่ในทะเบียน (ชื่อหลัก + ชื่ออื่น) — ชื่อวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" ไม่ใช่สถานที่จริง
  const siteNames = new Set<string>();
  for (const s of sites) {
    for (const n of [s.name, ...s.aliases.map((a) => a.name)])
      if (!isPlaceholderSite(n)) {
        add(n);
        siteNames.add(n.trim());
      }
  }
  return {
    ductRoutes,
    bandwidthRoutes: bandwidthRoutes.map((r) => ({ id: r.id, origin: r.origin, destination: r.destination, regionCode: r.region?.code ?? null })),
    customers: customers.map((c) => ({ id: c.id, companyName: c.companyName, regionIds: c.regions.map((r) => r.id) })),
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
    siteOptions,
    siteNames: [...siteNames].sort((a, b) => a.localeCompare(b, "th")),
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
