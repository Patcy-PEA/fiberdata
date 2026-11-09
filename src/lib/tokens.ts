/**
 * Design tokens สำหรับใช้ใน JS (กราฟ, SVG) — ค่าตรงกับ src/app/globals.css และ docs/DESIGN.md
 * ใน JSX ปกติให้ใช้ Tailwind class (bg-brand-navy, text-svc-bw ...) แทน
 */
export const colors = {
  primary: "#0E2A47",
  secondary: "#C69B2E",
  accent: "#7E5FD6",
  accentTint: "#F2EDFB",
  accentTintSoft: "#F7F4FC",
  bg: "#FBF7EF",
  surface: "#FFFFFF",
  text: "#1F2430",
  textMuted: "#6B7280",
  textSubtle: "#8F897A",
  border: "#ECE7DC",
  input: "#E3DED2",
  divider: "#F1EDE3",
  success: "#3B6D11",
  danger: "#A32D2D",
} as const;

export type ServiceGroup = "df" | "bw" | "site" | "duct";

export const serviceColors: Record<ServiceGroup, string> = {
  df: colors.primary,
  bw: colors.secondary,
  site: "#6E8BA8",
  duct: "#DBC27E",
};

/** สถานะ core: PENDING ใช้สีทอง และห้ามนับรวมกับ FREE (REQUIREMENTS §3) */
export const coreStatusColors = {
  IN_USE: colors.primary,
  PENDING: colors.secondary,
  FREE: colors.divider,
} as const;
