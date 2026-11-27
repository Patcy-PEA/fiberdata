import type { TX } from "@/lib/db";
import type { PortInput } from "./validate";

/**
 * ตรวจเส้นทาง / คู่สัญญา / สัญญา: เส้นทางต้องมีและไม่ถูกซ่อน; สัญญา (ถ้ามี) ต้องมีรายการ BANDWIDTH ในฉบับล่าสุดที่ชี้เส้นทางนั้น
 * และเป็นของคู่สัญญานั้น
 * แยกจาก save.ts เพื่อให้ทั้ง bandwidth/save และ reservations/save ใช้ได้โดยไม่ import วนกัน
 */
export async function portErrors(tx: TX, d: PortInput) {
  if (d.routeId) {
    const r = await tx.bandwidthRoute.findUnique({ where: { id: d.routeId }, select: { deletedAt: true } });
    if (!r || r.deletedAt) return { routeId: "ไม่พบเส้นทางนี้ในทะเบียน (อาจถูกลบหรือซ่อนไปแล้ว)" };
    if (d.contractId) {
      const latest = await tx.contractRevision.findFirst({ where: { contractId: d.contractId }, orderBy: { revisionNo: "desc" }, select: { id: true } });
      const uses = latest && (await tx.serviceLineItem.count({ where: { serviceType: "BANDWIDTH", bandwidthRouteId: d.routeId, phase: { revisionId: latest.id } } }));
      if (!uses) return { contractId: "สัญญานี้ไม่มีรายการ Bandwidth ที่ใช้เส้นทางนี้ในฉบับล่าสุด" };
    }
  }
  if (d.ownerType !== "CUSTOMER") return null;
  if (!(await tx.customer.findUnique({ where: { id: d.ownerCustomerId! }, select: { id: true } }))) return { ownerCustomerId: "ไม่พบคู่สัญญานี้" };
  if (!d.contractId) return null;
  const k = await tx.contract.findUnique({ where: { id: d.contractId }, select: { customerId: true } });
  if (!k || k.customerId !== d.ownerCustomerId) return { contractId: "สัญญานี้ไม่ใช่ของคู่สัญญาที่เลือก" };
  return null;
}

/**
 * อุปกรณ์ต้องอยู่ที่สถานที่ต้นทาง/ปลายทางที่ผูกของเส้นทาง (กฎเดียวกับตาราง port ในหน้าเส้นทาง)
 * เส้นทางที่ไม่มีปลายผูกสถานที่เลยรับทุกอุปกรณ์ — คืนข้อความผิดพลาดหรือ null
 */
export async function deviceAtRouteEndError(tx: TX, routeId: string, deviceId: string) {
  const r = await tx.bandwidthRoute.findUnique({ where: { id: routeId }, select: { originSiteId: true, destinationSiteId: true } });
  const sites = [r?.originSiteId, r?.destinationSiteId].filter((s): s is string => !!s);
  if (!sites.length) return null;
  const d = await tx.bandwidthDevice.findUnique({ where: { id: deviceId }, select: { siteId: true } });
  return d && sites.includes(d.siteId) ? null : "อุปกรณ์นี้ไม่ได้อยู่ที่ต้นทาง/ปลายทางของเส้นทาง";
}
