import type { AssetOwnerType } from "@/generated/prisma/enums";
import type { PortCounts } from "@/lib/bandwidth/load";
import { cn } from "@/lib/utils";

/** สีช่อง port ตามผู้ใช้งาน — ชุดเดียวกับช่อง core (ใช้งาน / กฟภ.ใช้เอง / จอง / ว่าง) */
export const PORT_CELL: Record<AssetOwnerType | "RESERVED" | "FREE", string> = {
  CUSTOMER: "border-primary bg-primary text-white",
  PEA: "border-svc-wl bg-svc-wl text-white",
  OTHER: "border-brand-purple bg-brand-purple-tint text-primary",
  RESERVED: "border-brand-purple bg-brand-purple-tint text-primary",
  FREE: "border-input bg-surface text-ink",
};

export const PORT_DOT: Record<AssetOwnerType | "RESERVED" | "FREE", string> = {
  CUSTOMER: "bg-primary",
  PEA: "bg-svc-wl",
  OTHER: "bg-brand-purple",
  RESERVED: "bg-brand-purple",
  FREE: "border border-ink-subtle/50 bg-surface",
};

export const portSummary = (c: PortCounts) =>
  [`คู่สัญญา ${c.customer}`, c.pea ? `ระบบงาน กฟภ. ${c.pea}` : "", c.other ? `อื่น ๆ ${c.other}` : "", c.reserved ? `จอง ${c.reserved}` : "", `ว่าง ${c.free}`, `จาก ${c.total} port`].filter(Boolean).join(" · ");

/** แถบสัดส่วนการใช้ port (ส่วนที่เหลือ = ว่าง) */
export function PortBar({ counts, className }: { counts: PortCounts; className?: string }) {
  const total = Math.max(counts.total, 1);
  const parts = [
    ["CUSTOMER", counts.customer],
    ["PEA", counts.pea],
    ["OTHER", counts.other],
    ["RESERVED", counts.reserved],
  ] as const;
  return (
    <div role="img" aria-label={portSummary(counts)} className={cn("flex h-2 overflow-hidden rounded-full bg-input", className)}>
      {parts.map(([k, n]) => n > 0 && <span key={k} className={PORT_DOT[k]} style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />)}
    </div>
  );
}
