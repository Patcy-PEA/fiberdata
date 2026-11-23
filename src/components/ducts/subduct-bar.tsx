import { CORE_DOT } from "@/components/fiber/core-tone";
import type { SubductCounts } from "@/lib/ducts/compute";
import { cn } from "@/lib/utils";

export const subductSummary = (c: SubductCounts) => `เช่าไปแล้ว ${c.rented} · คงเหลือ ${c.free} · จากทั้งหมด ${c.total} ท่อย่อย`;

/** แถบสัดส่วนท่อย่อยที่เช่าไปแล้ว (ส่วนที่เหลือ = คงเหลือ) */
export function SubductBar({ counts, className }: { counts: SubductCounts; className?: string }) {
  const total = Math.max(counts.total, 1);
  return (
    <div role="img" aria-label={subductSummary(counts)} className={cn("flex h-2 overflow-hidden rounded-full bg-input", className)}>
      {counts.rented > 0 && <span className={CORE_DOT.IN_USE} style={{ width: `${Math.min(100, (counts.rented / total) * 100)}%` }} />}
    </div>
  );
}
