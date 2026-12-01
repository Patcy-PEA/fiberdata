/**
 * คำนวณฝั่งการจอง core/port (pure — มี unit test)
 */
import type { AssetOwnerType, ReservationStatus } from "@/generated/prisma/enums";
import type { CoreRow, Planned } from "@/lib/fiber/compute";
import type { ReservationInput } from "./validate";

/** เฉพาะ กบท. และ กบข./กดส. จองได้ */
export const canReserve = (role: string) => role === "KBT" || role === "TECH";

/** สถานะใบจองจากจำนวนรายการที่ยังจองอยู่ (open) และที่ผูกสัญญาแล้ว (bound) — เคย LINKED แล้วสัญญาจบ (ไม่เหลือรายการ) ยังเป็น LINKED */
export const reservationStatus = (open: number, bound: number, current?: ReservationStatus): ReservationStatus =>
  open > 0 ? "OPEN" : bound > 0 || current === "LINKED" ? "LINKED" : "CANCELLED";

/** เลขที่ขอต้องไม่ว่าง ไม่ซ้ำ และเป็นจำนวนเต็ม 1–max; คืน error หรือ null */
function checkNumbers(numbers: number[], max: number, rangeError: string): string | null {
  if (!numbers.length) return "ระบุเลขที่ต้องการจอง";
  if (new Set(numbers).size !== numbers.length) return "เลขซ้ำกัน";
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > max)) return rangeError;
  return null;
}

/** core ที่จองได้ = สถานะว่างและไม่ผูกสัญญา (RESERVED ถือว่าไม่ว่าง) */
export function planReserveCores(rows: CoreRow[], numbers: number[], totalCores: number): Planned<{ ids: string[] }> {
  const bad = checkNumbers(numbers, totalCores, `เส้นทางนี้มี core 1–${totalCores}`);
  if (bad) return { ok: false, error: bad };
  const ids: string[] = [];
  for (const n of numbers) {
    const row = rows.find((r) => r.coreNumber === n);
    if (!row) return { ok: false, error: `ไม่พบ core ${n} ในเส้นทางนี้` };
    if (row.status !== "FREE" || row.serviceLineItemId) return { ok: false, error: `core ${n} ไม่ว่าง` };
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
