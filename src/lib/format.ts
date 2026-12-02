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
  return formatDmyBE(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(date));
}

/** "2026-02-11" (ค.ศ.) → "11/02/2569" (วัน/เดือน/ปี พ.ศ.) */
export function formatDmyBE(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${Number(y) + 543}`;
}

/** วันเวลา → "09/11/2569 10:30" (เวลาไทย) */
export function formatDateTimeBE(date: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${Number(p.year) + 543} ${p.hour}:${p.minute}`;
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

/** วันที่แจ้งเตือน: "วันนี้" / "เมื่อวาน" / วัน/เดือน/ปี พ.ศ. (ตามวันปฏิทินเวลาไทย) */
export function formatNotifDateTh(date: Date, now: Date = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
  const iso = day(date);
  if (iso === day(now)) return "วันนี้";
  if (iso === day(new Date(now.getTime() - 86_400_000))) return "เมื่อวาน";
  return formatDmyBE(iso);
}

/** "วันศุกร์ที่ 6 พฤศจิกายน 2569" */
export function formatFullDateTh(date: Date): string {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { ...o, timeZone: "Asia/Bangkok" }).format(date);
  return `${f({ weekday: "long" })}ที่ ${f({ day: "numeric", month: "long", year: "numeric" })}`;
}
