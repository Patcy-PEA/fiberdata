/**
 * คีย์เส้นทาง Bandwidth (pure): จุดเดียว = ชื่อเดียว; มีปลายทาง = คู่ที่ไม่สนทิศทาง (เหมือน ductRouteKey)
 */
import { normNode, routeKey } from "@/lib/contracts/routes";

export const bandwidthRouteKey = (origin: string, destination: string | null): string =>
  destination && destination.trim() ? routeKey(origin, destination) : normNode(origin);

export function findBandwidthRoute<T extends { origin: string; destination: string | null }>(routes: T[], origin: string, destination: string | null): T | null {
  const key = bandwidthRouteKey(origin, destination);
  return routes.find((r) => bandwidthRouteKey(r.origin, r.destination) === key) ?? null;
}

/** เส้นทางในทะเบียนแบบย่อ (ไว้จับคู่รายการ BANDWIDTH ในฟอร์มสัญญา) */
export type RouteLite = { id: string; origin: string; destination: string | null; regionCode: string | null };
