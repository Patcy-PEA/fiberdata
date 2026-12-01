import { fromDbDate } from "@/lib/billing";
import type { TX } from "@/lib/db";
import { releaseDuctsTx } from "@/lib/ducts/contract";
import { FREED_CORE, reservationIdsOfCoresTx, syncReservationsTx } from "@/lib/reservations/save";
import { replanLatestCoresTx } from "./save";

/**
 * ยกเลิกสัญญา (มีหนังสือแจ้งยกเลิกจริง) — ต่างจาก "ลบสัญญา" ที่ใช้เมื่อบันทึกผิด: ข้อมูลและประวัติอยู่ครบ
 * - ยกเลิกมีผลตั้งแต่ cancelledFrom → วันสิ้นสุดสัญญา = วันก่อนหน้า (ถ้าเดิมยาวกว่า)
 * - core ว่างตั้งแต่วันนั้น: ถึงวันแล้ว → คืนทันที, ยังไม่ถึง → งานประจำวัน (releaseDueCancellationsTx) คืนให้
 * เรียกใน auditedTransaction เท่านั้น
 */

const DAY = 86_400_000;
const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
const dayBefore = (s: string) => fromDbDate(new Date(asDate(s).getTime() - DAY));

/** คืน core ของสัญญา: มีเลข → ว่าง, รอระบุ → ลบ (พร้อมผลทดสอบของแถวนั้น) */
async function releaseCoresTx(tx: TX, contractId: string) {
  const owned = { serviceLineItem: { phase: { revision: { contractId } } } };
  const placeholders = (await tx.coreAssignment.findMany({ where: { ...owned, coreNumber: null }, select: { id: true } })).map((x) => x.id);
  await tx.coreLossRecord.deleteMany({ where: { coreAssignmentId: { in: placeholders } } });
  await tx.coreAssignment.deleteMany({ where: { id: { in: placeholders } } });
  const reservations = await reservationIdsOfCoresTx(tx, owned);
  const freed = await tx.coreAssignment.updateMany({ where: owned, data: FREED_CORE });
  await syncReservationsTx(tx, reservations);
  await releaseDuctsTx(tx, contractId);
  await tx.contract.update({ where: { id: contractId }, data: { coresReleasedAt: new Date() } });
  return freed.count + placeholders.length;
}

export async function cancelContractTx(tx: TX, contractId: string, from: string, ref: string | null, today: string): Promise<{ ok: true; released: boolean } | { message: string }> {
  const k = await tx.contract.findUnique({ where: { id: contractId }, select: { status: true, endDate: true } });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status === "CANCELLED") return { message: "สัญญานี้ถูกยกเลิกแล้ว" };
  const lastDay = dayBefore(from);
  const end = k.endDate ? fromDbDate(k.endDate) : null;
  await tx.contract.update({
    where: { id: contractId },
    data: { status: "CANCELLED", cancelledFrom: asDate(from), cancelRef: ref, ...(!end || lastDay < end ? { endDate: asDate(lastDay) } : {}) },
  });
  const due = from <= today;
  if (due) await releaseCoresTx(tx, contractId);
  return { ok: true, released: due };
}

/** กลับมาใช้งาน (กรณีกดยกเลิกผิด) — วันสิ้นสุดกลับเป็นของฉบับล่าสุด, core วางแผนใหม่ตามฉบับล่าสุด */
export async function reactivateContractTx(tx: TX, contractId: string, today: string): Promise<{ ok: true } | { message: string }> {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: { status: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { phases: { orderBy: { phaseNo: "desc" }, take: 1, select: { effectiveEnd: true } } } } },
  });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status !== "CANCELLED") return { message: "สัญญานี้ไม่ได้อยู่ในสถานะยกเลิก" };
  const end = k.revisions[0]?.phases[0]?.effectiveEnd ?? null;
  await tx.contract.update({ where: { id: contractId }, data: { status: "ACTIVE", cancelledFrom: null, cancelRef: null, coresReleasedAt: null, ...(end ? { endDate: end } : {}) } });
  await replanLatestCoresTx(tx, contractId, today);
  return { ok: true };
}

/** งานประจำวัน: สัญญาที่ยกเลิกและถึงวันมีผลแล้ว แต่ core ยังไม่คืน → คืน core */
export async function releaseDueCancellationsTx(tx: TX, today: string): Promise<number> {
  const due = await tx.contract.findMany({ where: { status: "CANCELLED", coresReleasedAt: null, cancelledFrom: { lte: asDate(today) } }, select: { id: true } });
  for (const c of due) await releaseCoresTx(tx, c.id);
  return due.length;
}
