import "server-only";
import { loadHistory } from "@/lib/history/load";
import { removedPortIdsOfRoute } from "./load-routes";

/**
 * ประวัติการแก้ไขของเส้นทางนี้ (ใหม่สุดก่อน): ข้อมูลเส้นทางเอง + port ที่อยู่บนเส้นทางตอนนี้ + port ที่เคยถูกล้างออกจากเส้นทางนี้
 * ขอบเขต: ไม่รวมอุปกรณ์/ประวัติของเส้นทางอื่น
 */
export async function loadRouteHistory(routeId: string, currentPortIds: string[], take = 20) {
  const portIds = [...new Set([...currentPortIds, ...(await removedPortIdsOfRoute(routeId))])];
  return loadHistory({ OR: [{ entity: "BandwidthPort", entityId: { in: portIds } }, { entity: "BandwidthRoute", entityId: routeId }] }, take);
}
