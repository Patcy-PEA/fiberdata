/** ข้อมูลที่ส่งจาก server → client ของหน้า Dashboard (serializable ทั้งหมด) */

export type Tone = "navy" | "gold" | "site" | "duct" | "muted" | "wl" | "opgw" | "pink" | "orange" | "teal" | "yellow" | "blue" | "green" | "purple";

/** แถวประวัติการแก้ไข: ใคร (ซ้าย) · ทำอะไร กับอะไร · ในหน้าไหน · เมื่อไหร่ · ค่าเดิม→ค่าใหม่ */
export type HistoryItem = {
  id: string;
  actor: string;
  unit: string;
  action: "เพิ่ม" | "ลบ" | "กู้คืน" | "แก้ไข";
  what: string;
  page: string;
  tone: Tone;
  relative: string;
  when: string;
  diff?: { before: string; after: string };
  /** แก้หลายช่องในครั้งเดียว: ช่องละบรรทัด "ช่อง: เดิม → ใหม่" */
  /** รายละเอียดของรายการที่เพิ่ม: ช่องละบรรทัด "ช่อง: ค่า" */
  facts?: { label: string; value: string }[];
  diffs?: { label: string; before: string; after: string }[];
};

export type DetailRow = {
  label: string;
  /** บรรทัดรองใต้ label เช่น ชื่อบริษัทใต้เลขสัญญา */
  label2?: string;
  /** ลิงก์ของแถว เช่น หน้าสัญญา (ใช้กับ label) */
  href?: string;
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
  big?: { label: string; value: string };
  chart?: { title: string; aria: string; tone: Tone; bars: { label: string; display: string; pct: number; active: boolean; /** กดแท่งแล้วเปิด panel นี้ */ panelKey?: string }[] };
  diff?: { before: string; after: string };
  rowsTitle?: string;
  rows?: DetailRow[];
  emptyRowsText?: string;
  /** รายการประวัติการแก้ไข (แสดงต่อจาก rows ใต้หัว rowsTitle) */
  history?: HistoryItem[];
  /** กลุ่มแถวเพิ่มเติมต่อจาก rows */
  sections?: { title: string; rows: DetailRow[] }[];
  kv?: { k: string; v: string }[];
  note?: string;
};

export type IconKey = "coin" | "bars" | "cal" | "doc" | "org" | "edit" | "plus" | "trash" | "core" | "upload" | "shield" | "users" | "wave" | "duct";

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

/** จุดหนึ่งของกราฟแนวโน้มรายได้ (ปี หรือ เดือน) — parts เรียงตาม RevenueTrend.groups */
export type TrendPoint = {
  /** ไม่ซ้ำภายในชุดเดียวกัน: "2569" (ปี) หรือ "2569-12" (เดือน) */
  key: string;
  label: string;
  total: number;
  parts: number[];
  text: string;
  partTexts: string[];
  /** ยอดช่วงเดียวกันของปีก่อน (เส้นเทียบ) — null = ไม่มีข้อมูลปีก่อน */
  prev: number | null;
  delta: string | null;
  deltaTone: "up" | "down" | "flat";
  /** กดดูรายละเอียดเต็มใน panel นี้ (ถ้ามี) */
  panelKey?: string;
};

export type RevenueTrend = {
  groups: { key: string; label: string; tone: Tone }[];
  /** เก่า → ใหม่ */
  years: TrendPoint[];
  /** ปี พ.ศ. → 12 เดือน (null = ยังไม่ถึงเดือนนั้น) */
  months: Record<number, (TrendPoint | null)[]>;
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
  /** การ์ดข้อมูลเขต (ทุกเขต หรือ เขตที่เลือก) ใช้ตัวกรองเดียวกับรายได้ตามประเภทบริการ */
  region: {
    /** null = ทุกเขต */
    code: string | null;
    /** ลำดับเขต 1–12 สำหรับสีประจำเขต (0 = ทุกเขต) */
    index: number;
    short: string;
    title: string;
    provinces: string;
    stats: { k: string; v: string }[];
    /** 3 สัญญาแรก (ค่าบริการมากสุด) — ทั้งหมดอยู่ใน panels.scopeContracts */
    topContracts: DetailRow[];
    contractCount: number;
  };
  kpis: Kpi[];
  /** กราฟแนวโน้มรายได้ทุกเขต (ขอบเขตเดียวกับ KPI) */
  trend: RevenueTrend;
  /** full = เต็มทศนิยม 2 ตำแหน่ง + "บาท" */
  services: { key: string; label: string; tone: Tone; full: string; pct: number }[];
  revTotalFull: string;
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
  /** 3 รายการล่าสุด — รูปแบบเดียวกับหน้า "ประวัติทั้งหมด" (HistoryList) */
  history: HistoryItem[];
  panels: Record<string, DetailPanel>;
  warnings: string[];
};
