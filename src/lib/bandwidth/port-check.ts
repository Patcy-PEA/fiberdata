import type { TX } from "@/lib/db";
import { contractCircuits } from "./circuits";
import { circuitKey, type PortInput } from "./validate";

/**
 * ตรวจคู่สัญญา / สัญญา / วงจร: สัญญาต้องเป็นของคู่สัญญานั้น และวงจรต้องอยู่ในฉบับล่าสุดของสัญญา
 * แยกจาก save.ts เพื่อให้ทั้ง bandwidth/save และ reservations/save ใช้ได้โดยไม่ import วนกัน
 */
export async function portErrors(tx: TX, d: PortInput) {
  if (d.ownerType !== "CUSTOMER") return null;
  if (!(await tx.customer.findUnique({ where: { id: d.ownerCustomerId! }, select: { id: true } }))) return { ownerCustomerId: "ไม่พบคู่สัญญานี้" };
  if (!d.contractId) return null;
  const k = await tx.contract.findUnique({ where: { id: d.contractId }, select: { customerId: true } });
  if (!k || k.customerId !== d.ownerCustomerId) return { contractId: "สัญญานี้ไม่ใช่ของคู่สัญญาที่เลือก" };
  if (d.lineOrigin) {
    const key = circuitKey(d.lineOrigin, d.lineDestination);
    const circuits = (await contractCircuits(tx, [d.contractId])).get(d.contractId) ?? [];
    if (!circuits.some((c) => c.key === key)) return { circuit: "ไม่พบวงจรนี้ในรายการ Bandwidth ของสัญญาฉบับล่าสุด" };
  }
  return null;
}
