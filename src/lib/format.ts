/** รูปแบบวันที่/เวลาภาษาไทย (พ.ศ.) สำหรับแสดงผล */

const rtf = new Intl.RelativeTimeFormat("th", { numeric: "auto" });

/** "10 นาทีที่แล้ว", "เมื่อวาน", ... ; เกิน 7 วันแสดงเป็นวันที่ */
export function formatRelativeTh(date: Date, now: Date = new Date()): string {
  const sec = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return "เมื่อสักครู่";
  if (abs < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(sec / 86400), "day");
  return formatDateTh(date);
}

/** "6 พ.ย. 2569" */
export function formatDateTh(date: Date): string {
  return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

/** "วันศุกร์ที่ 6 พฤศจิกายน 2569" */
export function formatFullDateTh(date: Date): string {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { ...o, timeZone: "Asia/Bangkok" }).format(date);
  return `${f({ weekday: "long" })}ที่ ${f({ day: "numeric", month: "long", year: "numeric" })}`;
}
