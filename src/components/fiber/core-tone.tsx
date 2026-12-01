import type { CoreStatus } from "@/generated/prisma/enums";
import type { CoreCounts } from "@/lib/fiber/compute";
import { CORE_STATUS_LABEL } from "@/lib/fiber/labels";
import { cn } from "@/lib/utils";

/** สีช่อง core ตามสถานะ — token เท่านั้น (DESIGN.md); "รอระบุ" สีทอง แยกจาก "ว่าง"; ตัวอักษรบนพื้น ≥ 4.5:1 */
export const CORE_CELL: Record<CoreStatus, string> = {
  IN_USE: "border-primary bg-primary text-white",
  RESERVED: "border-brand-purple bg-brand-purple-tint text-primary",
  PEA_INTERNAL: "border-svc-wl bg-svc-wl text-white",
  FAULTY: "border-danger bg-danger text-white",
  FREE: "border-input bg-surface text-ink",
  PENDING: "border-brand-gold bg-brand-gold/15 text-ink",
};

/** จุดสีในคำอธิบาย/แถบ */
export const CORE_DOT: Record<CoreStatus, string> = {
  IN_USE: "bg-primary",
  RESERVED: "bg-brand-purple",
  PEA_INTERNAL: "bg-svc-wl",
  FAULTY: "bg-danger",
  FREE: "bg-input",
  PENDING: "bg-brand-gold",
};

export function CoreStatusBadge({ status, label, tone, className }: { status: CoreStatus; label?: string; /** แทนสีตามสถานะทั้งชุด (ไม่ merge กับสีเดิม) */ tone?: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", tone ?? CORE_CELL[status], className)}>
      {label ?? CORE_STATUS_LABEL[status]}
    </span>
  );
}

const SEGMENTS: { key: keyof CoreCounts; status: CoreStatus }[] = [
  { key: "inUse", status: "IN_USE" },
  { key: "reserved", status: "RESERVED" },
  { key: "internal", status: "PEA_INTERNAL" },
  { key: "faulty", status: "FAULTY" },
  { key: "pending", status: "PENDING" },
];

/** ข้อความสรุปสำหรับ aria-label ของแถบ */
export const coreSummary = (c: CoreCounts) =>
  [
    `ใช้งาน ${c.inUse}`,
    c.pending ? `รอระบุ ${c.pending}` : "",
    c.reserved ? `จอง ${c.reserved}` : "",
    c.internal ? `กฟภ.ใช้เอง ${c.internal}` : "",
    c.faulty ? `ชำรุด ${c.faulty}` : "",
    `ว่าง ${c.free}`,
    `จาก ${c.total} core`,
  ]
    .filter(Boolean)
    .join(" · ");

/** แถบสัดส่วนการใช้ core ของเส้นทาง (ส่วนที่เหลือ = ว่าง) */
export function CoreBar({ counts, className }: { counts: CoreCounts; className?: string }) {
  const total = Math.max(counts.total, 1);
  return (
    <div role="img" aria-label={coreSummary(counts)} className={cn("flex h-2 overflow-hidden rounded-full bg-input", className)}>
      {SEGMENTS.map(({ key, status }) => counts[key] > 0 && <span key={key} className={CORE_DOT[status]} style={{ width: `${Math.min(100, (counts[key] / total) * 100)}%` }} />)}
    </div>
  );
}
