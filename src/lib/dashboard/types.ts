/** ข้อมูลที่ส่งจาก server → client ของหน้า Dashboard (serializable ทั้งหมด) */

export type Tone = "navy" | "gold" | "site" | "duct" | "muted";

export type DetailRow = {
  label: string;
  value: string;
  sub?: string;
  /** 0–100 */
  barPct?: number;
  tone?: Tone;
  active?: boolean;
};

export type DetailPanel = {
  eyebrow: string;
  title: string;
  subtitle: string;
  big?: { label: string; value: string; exact?: string };
  chart?: { title: string; aria: string; tone: Tone; bars: { label: string; display: string; pct: number; active: boolean }[] };
  diff?: { before: string; after: string };
  rowsTitle?: string;
  rows?: DetailRow[];
  emptyRowsText?: string;
  kv?: { k: string; v: string }[];
  note?: string;
};

export type IconKey = "coin" | "bars" | "cal" | "doc" | "org" | "edit" | "plus" | "trash" | "core" | "upload" | "shield";

export type Kpi = {
  id: string;
  label: string;
  value: string;
  delta?: string;
  deltaTone: "up" | "down" | "none";
  note: string;
  icon: IconKey;
  tone: Tone;
};

export type DashboardView = {
  todayLabel: string;
  scopeLabel: string;
  filters: {
    year: number; // พ.ศ.
    month: number; // 1–12
    regionCode: string | null;
    years: number[];
    maxMonth: Record<number, number>;
    regions: { code: string; office: string }[];
  };
  region: null | {
    code: string;
    short: string;
    office: string;
    provinces: string;
    stats: { k: string; v: string }[];
  };
  kpis: Kpi[];
  services: { key: string; label: string; tone: Tone; value: string; exact: string; pct: number }[];
  revTotal: string;
  revTotalExact: string;
  core: {
    pct: string;
    sub: string;
    aria: string;
    usedPct: number;
    pendingPct: number;
    inUse: string;
    pending: string;
    free: string;
  };
  history: { id: string; title: string; meta: string; icon: IconKey; tone: Tone }[];
  panels: Record<string, DetailPanel>;
  warnings: string[];
};
