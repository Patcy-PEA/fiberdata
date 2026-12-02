/** หลักประกันใกล้หมด: แจ้ง กบท. ที่ 60 และ 30 วันก่อนสิ้นสุด (ใช้ทั้งการ์ดในหน้าสัญญาและตัวแจ้งเตือน) */
export const GUARANTEE_WARN_DAYS = [60, 30] as const;

export type GuaranteeState = "EXPIRED" | "EXPIRING" | "OK";

const DAY = 86_400_000;
export const daysLeft = (today: string, validTo: string) => Math.round((Date.parse(validTo) - Date.parse(today)) / DAY);

/** validTo = null → ไม่มีวันหมดอายุ ถือว่ายังมีผลเสมอ */
export function guaranteeState(today: string, validTo: string | null): { state: GuaranteeState; left: number } {
  if (!validTo) return { state: "OK", left: 0 };
  const left = daysLeft(today, validTo);
  return { left, state: left < 0 ? "EXPIRED" : left <= GUARANTEE_WARN_DAYS[0] ? "EXPIRING" : "OK" };
}
