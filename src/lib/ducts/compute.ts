/**
 * คำนวณฝั่งท่อร้อยสาย (pure — มี unit test): คีย์จุด, จับคู่จุด, วางแผน "รอระบุ" ของสัญญา, ยอดรวมรายการ
 */
import { normNode, routeKey } from "@/lib/contracts/routes";
import type { RegionRef } from "@/lib/customers/compute";
import { SUBDUCTS_PER_MAIN } from "./labels";

/** คีย์จุด: จุดเดียว = ชื่อเดียว; มีปลายทาง = คู่ที่ไม่สนทิศทาง */
export const ductRouteKey = (origin: string, destination: string | null): string => (destination && destination.trim() ? routeKey(origin, destination) : normNode(origin));

export type RouteLite = { id: string; origin: string; destination: string | null; distanceKm: string; mainDucts: number; regionCode: string | null };

export function findDuctRoute<T extends Pick<RouteLite, "origin" | "destination">>(routes: T[], origin: string, destination: string | null): T | null {
  const key = ductRouteKey(origin, destination);
  return routes.find((r) => ductRouteKey(r.origin, r.destination) === key) ?? null;
}

/** จำนวนท่อย่อยสูงสุดของจุด */
export const subductCapacity = (mainDucts: number): number => mainDucts * SUBDUCTS_PER_MAIN;

export type DuctNeed = { key: string; routeId: string; count: number };
export type ExistingBooking = { id: string; routeId: string; subductId: string | null; serviceLineItemId: string | null };
export type DuctPlan = {
  relink: { id: string; key: string }[];
  createPending: { routeId: string; key: string; count: number }[];
  removePending: string[];
  releaseAssigned: string[];
};

/**
 * วางแผนแถวจองของสัญญาให้ตรงกับรายการ CONDUIT ในระยะที่มีผล — ต่อจุด:
 * แถวเดิมที่ระบุท่อย่อยแล้วผูกก่อน แล้วรอระบุ; ที่ขาด → สร้างรอระบุ; ที่เกิน → ลบรอระบุก่อน แล้วคืนที่ระบุแล้ว
 */
export function planDucts(existing: ExistingBooking[], needs: DuctNeed[]): DuctPlan {
  const plan: DuctPlan = { relink: [], createPending: [], removePending: [], releaseAssigned: [] };
  const pool = new Map<string, ExistingBooking[]>();
  for (const b of [...existing].sort((a, b) => Number(a.subductId == null) - Number(b.subductId == null))) pool.set(b.routeId, [...(pool.get(b.routeId) ?? []), b]);

  for (const n of needs) {
    const own = pool.get(n.routeId) ?? [];
    const take = own.splice(0, n.count);
    for (const b of take) if (b.serviceLineItemId !== n.key) plan.relink.push({ id: b.id, key: n.key });
    if (take.length < n.count) plan.createPending.push({ routeId: n.routeId, key: n.key, count: n.count - take.length });
  }
  for (const left of pool.values())
    for (const b of left) (b.subductId == null ? plan.removePending : plan.releaseAssigned).push(b.id);
  return plan;
}

/** ท่อย่อยไม่มีเลขให้ระบุ — นับแค่เช่าไปกี่ท่อ เหลือกี่ท่อ (คงเหลือไม่ติดลบ) */
export type SubductCounts = { total: number; rented: number; free: number };

export function countSubducts(mainDucts: number, rented: number): SubductCounts {
  const total = subductCapacity(mainDucts);
  return { total, rented, free: Math.max(0, total - rented) };
}

export type RouteListItem = {
  id: string;
  origin: string;
  destination: string | null;
  distanceKm: string;
  region: RegionRef | null;
  province: string | null;
  mainDucts: number;
  subducts: SubductCounts;
};

export function totalsOf(items: RouteListItem[]) {
  const t = { routes: items.length, distanceKm: 0, total: 0, rented: 0, free: 0 };
  for (const i of items) {
    t.distanceKm += Number(i.distanceKm);
    t.total += i.subducts.total;
    t.rented += i.subducts.rented;
    t.free += i.subducts.free;
  }
  t.distanceKm = Math.round(t.distanceKm * 1000) / 1000;
  return t;
}
