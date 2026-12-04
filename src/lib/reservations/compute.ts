/**
 * คำนวณฝั่งการจอง core/port (pure — มี unit test)
 */
import type { AssetOwnerType, CoreStatus, ReservationStatus } from "@/generated/prisma/enums";
import type { CoreRow, Planned } from "@/lib/fiber/compute";
import type { ReservationInput } from "./validate";

/** เฉพาะ กบท. และ กบข./กดส. จองได้ */
export const canReserve = (role: string) => role === "KBT" || role === "TECH";

/** ยืนยัน/ไม่รับการจอง: เฉพาะ กบข./กดส. */
export const canConfirm = (role: string) => role === "TECH";

type CoreHold = { status: CoreStatus; serviceLineItemId: string | null; reservationId: string | null };

/** core ที่ใบจองยังถืออยู่โดยไม่มีสัญญา: รอยืนยัน (RESERVED) หรือยืนยันแล้วของใบภายนอก (IN_USE ไม่มีรายการบริการ) */
export const isHeldCore = (c: CoreHold) => c.reservationId != null && c.serviceLineItemId == null && (c.status === "RESERVED" || c.status === "IN_USE");

/** core ของใบจองที่ยังรอ กบข. ยืนยันจอง */
export const isPendingCore = (c: CoreHold) => c.status === "RESERVED" && c.reservationId != null;

/**
 * สถานะใบจอง — held = รายการที่ใบยังถือ (ไม่มีสัญญา), bound = รายการที่ผูกสัญญาแล้ว
 * ไม่เหลือรายการ: เคยผูก → LINKED; ภายในที่ยืนยันแล้ว → CONFIRMED (ถาวร); อื่น ๆ → CANCELLED
 */
export function reservationStatus(c: { held: number; bound: number; confirmed: boolean; internal: boolean; current?: ReservationStatus }): ReservationStatus {
  if (c.held > 0) return c.confirmed ? "CONFIRMED" : "OPEN";
  if (c.bound > 0 || c.current === "LINKED") return "LINKED";
  return c.internal && c.confirmed ? "CONFIRMED" : "CANCELLED";
}

/** เลขที่ขอต้องไม่ว่าง ไม่ซ้ำ และเป็นจำนวนเต็ม 1–max; คืน error หรือ null */
function checkNumbers(numbers: number[], max: number, rangeError: string): string | null {
  if (!numbers.length) return "ระบุเลขที่ต้องการจอง";
  if (new Set(numbers).size !== numbers.length) return "เลขซ้ำกัน";
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > max)) return rangeError;
  return null;
}

/** สถานะที่ กบท. ตั้งเอง — core ที่ไม่ผูกสัญญาและไม่ถูกใบจองถืออยู่ จอง/บันทึกบริษัทใช้งานทับได้ (เหตุผล/ผู้ใช้งานเดิมถูกแทนที่ ประวัติอยู่ใน audit log) */
export const RESERVABLE_CORE_STATUSES: CoreStatus[] = ["FREE", "PEA_INTERNAL", "FAULTY"];

/** core ที่จองได้ = สถานะว่าง/กฟภ.ใช้เอง/ชำรุด ที่ไม่ผูกสัญญาและไม่ถูกใบจองถือ (RESERVED/IN_USE ถือว่าไม่ว่าง) */
export function planReserveCores(rows: CoreRow[], numbers: number[], totalCores: number): Planned<{ ids: string[] }> {
  const bad = checkNumbers(numbers, totalCores, `เส้นทางนี้มี core 1–${totalCores}`);
  if (bad) return { ok: false, error: bad };
  const ids: string[] = [];
  for (const n of numbers) {
    const row = rows.find((r) => r.coreNumber === n);
    if (!row) return { ok: false, error: `ไม่พบ core ${n} ในเส้นทางนี้` };
    if (!RESERVABLE_CORE_STATUSES.includes(row.status) || row.serviceLineItemId || row.reservationId) return { ok: false, error: `core ${n} ไม่ว่าง` };
    ids.push(row.id);
  }
  return { ok: true, plan: { ids } };
}

/** `used` = เลข port ที่มีผู้ใช้งาน/จองอยู่แล้ว */
export function planReservePorts(portCount: number, used: number[], numbers: number[]): Planned<{ numbers: number[] }> {
  const bad = checkNumbers(numbers, portCount, `อุปกรณ์นี้มี port 1–${portCount}`);
  if (bad) return { ok: false, error: bad };
  const taken = numbers.find((n) => used.includes(n));
  if (taken !== undefined) return { ok: false, error: `port ${taken} ไม่ว่าง` };
  return { ok: true, plan: { numbers } };
}

/** ผู้ใช้งาน port ที่ได้จากการจอง: มีคู่สัญญา → CUSTOMER; ไม่มี → ภายใน=PEA / ภายนอก=OTHER (เก็บชื่อหน่วยงาน) */
export function portOwnerOf(i: ReservationInput): { ownerType: AssetOwnerType; ownerCustomerId: string | null; ownerName: string | null } {
  if (i.customerId) return { ownerType: "CUSTOMER", ownerCustomerId: i.customerId, ownerName: null };
  return { ownerType: i.orgKind === "INTERNAL" ? "PEA" : "OTHER", ownerCustomerId: null, ownerName: i.orgName };
}
