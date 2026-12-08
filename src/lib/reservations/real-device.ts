import type { TX } from "@/lib/db";
import type { Saved } from "@/lib/fiber/save";
import { ensureRouteDeviceTx, SaveRollback } from "@/lib/bandwidth/save";
import { NEW_DEVICE_PREFIX } from "@/lib/bandwidth/standard";

/**
 * อุปกรณ์เริ่มต้นของเส้นทางที่ยังไม่ถูกสร้าง (new:<siteId> จากหน้าเส้นทาง) → สร้างให้ใน tx เดียวกับใบจอง/การบันทึกใช้งาน;
 * ใบจองไม่สำเร็จ = throw SaveRollback ยกเลิกทั้งหมด (ไม่ทิ้งอุปกรณ์ที่สร้างแล้ว)
 */
export async function withRealDevice(tx: TX, deviceId: string, routeId: string, by: string, go: (id: string) => Promise<Saved<{ id: string }>>): Promise<Saved<{ id: string }>> {
  if (!deviceId.startsWith(NEW_DEVICE_PREFIX)) return go(deviceId);
  if (!routeId) return { message: "ไม่พบเส้นทางสำหรับสร้างอุปกรณ์เริ่มต้น — โหลดหน้าใหม่" };
  const dev = await ensureRouteDeviceTx(tx, routeId, deviceId.slice(NEW_DEVICE_PREFIX.length), by);
  if (!("ok" in dev)) return dev as Saved<{ id: string }>;
  const r = await go(dev.id);
  if (!("ok" in r)) throw new SaveRollback(r as Saved);
  return r;
}
