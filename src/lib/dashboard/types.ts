/** ข้อมูลที่ส่งจาก server → client ของหน้า Dashboard (serializable ทั้งหมด) */

export type Tone = "navy" | "gold" | "site" | "duct" | "muted";

export type DetailRow = {
  label: string;
  /** บรรทัดรองใต้ label เช่น ชื่อบริษัทใต้เลขสัญญา */
  label2?: string;
  value: string;
  sub?: string;
  /** 0–100 */
  barPct?: number;
  tone?: Tone;
  /** ถ้าเป็นแถวของเขต: ลำดับเขต 1–12 → ใช้สีประจำเขตแทน tone */
  regionIndex?: number;
  active?: boolean;
  /** แถวย่อยที่กดเปิด/ปิดได้ เช่น รายชื่อสัญญาในเขต */
  children?: DetailRow[];
  childrenLabel?: string;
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
  /** กลุ่มแถวเพิ่มเติมต่อจาก rows */
  sections?: { title: string; rows: DetailRow[] }[];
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
  /** ช่วงที่ใช้กับ "รายได้ตามประเภทบริการ" เช่น "มี.ค. 2569", "ม.ค. – มี.ค. 2569", "ทั้งปี 2568" */
  periodLabel: string;
  filters: {
    year: number; // พ.ศ.
    month: number; // 1–12 (เดือนของ KPI และเดือนสิ้นสุดของช่วง)
    period: "month" | "range" | "year";
    fromMonth: number;
    toMonth: number;
    regionCode: string | null;
    years: number[];
    maxMonth: Record<number, number>;
    regions: { code: string; office: string; index: number }[];
  };
  /** การ์ดข้อมูลเขต (แสดงตลอด เลือกเขตเองได้) */
  region: {
    code: string;
    /** ลำดับเขต 1–12 สำหรับสีประจำเขต */
    index: number;
    short: string;
    office: string;
    provinces: string;
    monthLabel: string;
    stats: { k: string; v: string }[];
    contracts: DetailRow[];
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
