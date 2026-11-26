import "server-only";
import { db } from "@/lib/db";
import type { RegionRef } from "@/lib/customers/compute";
import { countSubducts, type RouteLite, type RouteListItem } from "./compute";

export type { RouteListItem, RouteLite };

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });
const byThai = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export type DuctQuery = { q?: string; region?: string; contract?: string };

export async function listRoutes(query: DuctQuery): Promise<{ items: RouteListItem[]; total: number }> {
  const rows = await db.conduitRoute.findMany({
    where: { deletedAt: null },
    include: {
      region: true,
      _count: { select: { mainDucts: true } },
      bookings: { select: { contractId: true } },
    },
  });
  const all = rows
    .map((r) => {
      const item: RouteListItem = {
        id: r.id,
        origin: r.origin,
        destination: r.destination,
        distanceKm: r.distanceKm.toString(),
        region: r.region ? regionRef(r.region) : null,
        province: r.province,
        mainDucts: r._count.mainDucts,
        subducts: countSubducts(r._count.mainDucts, r.bookings.length),
      };
      return { item, contractIds: new Set(r.bookings.map((b) => b.contractId).filter((x): x is string => !!x)), district: r.district };
    })
    .sort((a, b) => (a.item.region?.index ?? 99) - (b.item.region?.index ?? 99) || byThai(a.item.origin, b.item.origin) || byThai(a.item.destination ?? "", b.item.destination ?? ""));

  const q = query.q?.trim().toLowerCase();
  const items = all
    .filter(({ item, contractIds, district }) => {
      if (query.region && item.region?.code !== query.region) return false;
      if (query.contract && !contractIds.has(query.contract)) return false;
      if (q && ![item.origin, item.destination, item.province, district].some((v) => v?.toLowerCase().includes(q))) return false;
      return true;
    })
    .map((x) => x.item);
  return { items, total: all.length };
}

/** ผู้เช่าของจุด (รวมจำนวนท่อย่อยต่อสัญญา) — ท่อย่อยไม่มีเลขให้ระบุ นับแค่จำนวน */
export type Renter = { customerId: string; customerName: string; contractId: string | null; contractNo: string | null; count: number };

export type RouteFile = { id: string; title: string | null; fileName: string; mimeType: string | null; sizeBytes: number | null; uploadedAt: Date };

export type RouteDetail = {
  id: string;
  origin: string;
  destination: string | null;
  distanceKm: string;
  regionId: string | null;
  region: RegionRef | null;
  province: string | null;
  district: string | null;
  note: string | null;
  /** จำนวนท่อใหญ่ (1–2) */
  mainDucts: number;
  renters: Renter[];
  files: RouteFile[];
  /** รายการบริการในสัญญา (ทุกฉบับ) ที่อ้างถึงจุดนี้ — มี = ลบแล้วซ่อนแทนลบจริง */
  lineItemCount: number;
  bookingCount: number;
};

export async function loadRoute(id: string): Promise<RouteDetail | null> {
  const r = await db.conduitRoute.findFirst({
    where: { id, deletedAt: null },
    include: {
      region: true,
      _count: { select: { lineItems: true, mainDucts: true } },
      documents: { orderBy: { uploadedAt: "desc" } },
      bookings: { include: { customer: { select: { companyName: true } }, contract: { select: { contractNo: true } } } },
    },
  });
  if (!r) return null;
  const renters = new Map<string, Renter>();
  for (const b of r.bookings) {
    const k = `${b.contractId ?? ""}|${b.customerId}`;
    const hit = renters.get(k);
    if (hit) hit.count++;
    else renters.set(k, { customerId: b.customerId, customerName: b.customer.companyName, contractId: b.contractId, contractNo: b.contract?.contractNo ?? null, count: 1 });
  }
  return {
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    distanceKm: r.distanceKm.toString(),
    regionId: r.regionId,
    region: r.region ? regionRef(r.region) : null,
    province: r.province,
    district: r.district,
    note: r.note,
    mainDucts: r._count.mainDucts,
    files: r.documents.map((d) => ({ id: d.id, title: d.title, fileName: d.fileName, mimeType: d.mimeType, sizeBytes: d.sizeBytes, uploadedAt: d.uploadedAt })),
    renters: [...renters.values()].sort((a, b) => byThai(a.customerName, b.customerName)),
    lineItemCount: r._count.lineItems,
    bookingCount: r.bookings.length + r.documents.length,
  };
}

/** จุดทั้งหมดที่ยังไม่ถูกลบ (ใช้เลือกในฟอร์มสัญญา) */
export async function loadRouteLites(): Promise<RouteLite[]> {
  const rows = await db.conduitRoute.findMany({
    where: { deletedAt: null },
    orderBy: [{ origin: "asc" }, { destination: "asc" }],
    include: { region: { select: { code: true } }, _count: { select: { mainDucts: true } } },
  });
  return rows.map((r) => ({ id: r.id, origin: r.origin, destination: r.destination, distanceKm: r.distanceKm.toString(), mainDucts: r._count.mainDucts, regionCode: r.region?.code ?? null }));
}
