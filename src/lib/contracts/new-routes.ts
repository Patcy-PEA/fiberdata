/**
 * เส้นทาง/จุดใหม่ที่จะถูกสร้างในทะเบียน (Fiber optic / ท่อร้อยสาย / Bandwidth) ตอนบันทึก — ใช้ทั้งฟอร์มสัญญาและใบเสนอ
 * เพื่อแสดง modal สรุปก่อนยืนยัน (กติกาจับคู่ต้องตรงกับ resolver ฝั่ง server)
 */
import { bandwidthRouteKey, findBandwidthRoute } from "@/lib/bandwidth/route-key";
import { findDuctRoute } from "@/lib/ducts/compute";
import type { ContractFormOptions } from "./load-form";
import { findSegment, newRoutesOf, type NewRoute, type SegmentLite } from "./routes";
import type { ServiceType } from "@/generated/prisma/enums";
import { FIBER_TYPES, type LineDraft } from "./validate";

type Options = Pick<ContractFormOptions, "segments" | "ductRoutes" | "bandwidthRoutes">;

/** แถวที่จะสร้างเส้นทาง/จุดใหม่ในทะเบียนตอนบันทึก */
export function isNewRouteLine(l: LineDraft, options: Options): boolean {
  const t = l.serviceType as ServiceType;
  const dest = l.destination.trim() || null;
  if (!l.origin.trim()) return false;
  if (FIBER_TYPES.includes(t)) return !l.fiberSegmentId && !!dest && !findSegment(options.segments as SegmentLite[], t, l.cableType || null, l.origin, dest);
  if (t === "CONDUIT") return !l.conduitRouteId && !findDuctRoute(options.ductRoutes, l.origin, dest);
  if (t === "BANDWIDTH") return !l.bandwidthRouteId && !findBandwidthRoute(options.bandwidthRoutes, l.origin, dest);
  return false;
}

/** เส้นทางใหม่ไม่ซ้ำ (ไม่สนทิศทาง) จากทุกแถวที่เลือกประเภทบริการแล้ว */
export function pendingNewRoutes(allLines: LineDraft[], options: Options): NewRoute[] {
  const lines = allLines.filter((l) => l.serviceType);
  const fiber: NewRoute[] = newRoutesOf(
    lines
      .filter((l) => FIBER_TYPES.includes(l.serviceType as ServiceType))
      .map((l) => ({
        serviceType: l.serviceType as ServiceType,
        cableType: l.cableType || null,
        origin: l.origin,
        destination: l.destination,
        fiberSegmentId: l.fiberSegmentId || null,
        distanceKm: l.distanceKm,
      })),
    options.segments as SegmentLite[],
  ).map((r) => ({ ...r, registry: "FIBER" as const }));
  const other = new Map<string, NewRoute>();
  for (const l of lines) {
    const registry = l.serviceType === "CONDUIT" ? "CONDUIT" : l.serviceType === "BANDWIDTH" ? "BANDWIDTH" : null;
    if (registry && isNewRouteLine(l, options)) other.set(`${registry}|${bandwidthRouteKey(l.origin, l.destination.trim() || null)}`, { origin: l.origin.trim(), destination: l.destination.trim(), cableType: null, registry, distanceKm: l.distanceKm.trim() || null });
  }
  return [...fiber, ...other.values()];
}
