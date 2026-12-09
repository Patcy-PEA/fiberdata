import type { IconKey, Tone } from "@/lib/dashboard/types";

/** สีตาม token เท่านั้น (DESIGN.md) */
export const TONE_BG: Record<Tone, string> = {
  navy: "bg-primary",
  gold: "bg-brand-gold",
  site: "bg-svc-site",
  duct: "bg-svc-duct",
  muted: "bg-ink-subtle",
  wl: "bg-svc-wl",
  opgw: "bg-svc-opgw",
  // พาสเทลประจำกลุ่มบริการ (กราฟรายได้/การ์ดเขต)
  pink: "bg-pastel-pink-bar",
  yellow: "bg-pastel-yellow-bar",
  orange: "bg-pastel-orange-bar",
  teal: "bg-pastel-teal-bar",
  blue: "bg-pastel-blue-bar",
  green: "bg-pastel-green-bar",
  purple: "bg-pastel-purple-bar",
};

export const TONE_CHIP: Record<Tone, string> = {
  navy: "bg-brand-purple-tint text-primary",
  gold: "bg-brand-gold/15 text-brand-gold", // ไอคอนตกแต่ง (aria-hidden) ไม่ใช่ข้อความ
  site: "bg-svc-site/15 text-svc-site",
  duct: "bg-svc-duct/25 text-primary",
  muted: "bg-divider text-ink-muted",
  wl: "bg-svc-wl/15 text-svc-wl",
  opgw: "bg-svc-opgw/15 text-svc-opgw",
  pink: "bg-pastel-pink text-pastel-pink-ink",
  yellow: "bg-pastel-yellow text-pastel-yellow-ink",
  orange: "bg-pastel-orange text-pastel-orange-ink",
  teal: "bg-pastel-teal text-pastel-teal-ink",
  blue: "bg-pastel-blue text-pastel-blue-ink",
  green: "bg-pastel-green text-pastel-green-ink",
  purple: "bg-pastel-purple text-pastel-purple-ink",
};

/** พื้นไอคอนการ์ด KPI แบบพาสเทลหลายสี — ใช้วนตามลำดับการ์ด (ชมพู เหลือง ฟ้า เขียว ม่วง) */
export const KPI_CHIPS = [
  "bg-pastel-pink text-pastel-pink-ink",
  "bg-pastel-yellow text-pastel-yellow-ink",
  "bg-pastel-blue text-pastel-blue-ink",
  "bg-pastel-green text-pastel-green-ink",
  "bg-pastel-purple text-pastel-purple-ink",
];

/** แท่งในแผงรายละเอียดที่ไม่ได้ระบุสี — วนพาสเทลตามลำดับแถว */
export const PASTEL_BARS = [
  "bg-pastel-purple-bar",
  "bg-pastel-blue-bar",
  "bg-pastel-green-bar",
  "bg-pastel-yellow-bar",
  "bg-pastel-pink-bar",
];

/** สีประจำ 12 เขต (index 1–12 = Region.sortOrder) — เขียนเต็มเพื่อให้ Tailwind สแกนเจอ */
const REGION_BG = [
  "bg-region-1", "bg-region-2", "bg-region-3", "bg-region-4", "bg-region-5", "bg-region-6",
  "bg-region-7", "bg-region-8", "bg-region-9", "bg-region-10", "bg-region-11", "bg-region-12",
];
/** พื้นการ์ดข้อมูลเขต: ไล่เฉดอ่อนมากจากสีประจำเขต + ขอบสีเดียวกัน (เขียนเต็มเพื่อให้ Tailwind สแกนเจอ) */
const REGION_TINT = [
  "border-region-1/25 from-region-1/10", "border-region-2/25 from-region-2/10", "border-region-3/25 from-region-3/10",
  "border-region-4/25 from-region-4/10", "border-region-5/25 from-region-5/10", "border-region-6/25 from-region-6/10",
  "border-region-7/25 from-region-7/10", "border-region-8/25 from-region-8/10", "border-region-9/25 from-region-9/10",
  "border-region-10/25 from-region-10/10", "border-region-11/25 from-region-11/10", "border-region-12/25 from-region-12/10",
];
export const regionTint = (index: number) => REGION_TINT[(index - 1) % 12] ?? "border-brand-purple/25 from-brand-purple-soft";

export const regionBg = (index: number) => REGION_BG[(index - 1) % 12] ?? "bg-primary";

export const ICONS: Record<IconKey, string> = {
  coin: "M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17M12 7.5v9M9.3 15c0 1.1 1.1 1.8 2.7 1.8 1.9 0 2.8-.8 2.8-1.9 0-1.3-1.2-1.6-2.8-1.9-1.6-.3-2.7-.7-2.7-1.9 0-1 .9-1.8 2.7-1.8 1.4 0 2.4.5 2.7 1.4",
  bars: "M4 20h16M6 16V11M10 16V7M14 16v-6M18 16V5",
  cal: "M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5M4 9.5h16M9 14l2 2 4-4",
  doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 13h5M10 16.5h5",
  org: "M4 21V8l8-4 8 4v13M9 21v-6h6v6M9 11h.01M15 11h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  plus: "M7 3h7l4 4v14H7zM14 3v4h4M12 11v6M9 14h6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  core: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8h.01M15.5 10.5h.01M14 15h.01M10 15h.01M8.5 10.5h.01",
  upload: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v4h14v-4",
  shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z",
  users: "M9 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 6.5a2.5 2.5 0 0 1 0 5M17 14c2.2.4 3.5 2 3.5 4",
  wave: "M3 12h3l2-6 4 12 2-6h7",
  duct: "M3 9h18v6H3zM8 9v6M16 9v6",
};
