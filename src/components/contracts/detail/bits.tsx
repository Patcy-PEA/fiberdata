import type { ReactNode } from "react";
import { formatBaht, type MoneyInput } from "@/lib/billing";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";

export const card = "rounded-card border border-border bg-card shadow-card";

export function Section({ id, title, subtitle, actions, children, className }: { id: string; title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn(card, "min-w-0", className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-divider px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Info({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="mb-1 text-sm text-ink-muted">{label}</dt>
      <dd className="text-base break-words">{children}</dd>
    </div>
  );
}

export const Empty = ({ children = "ยังไม่ระบุ" }: { children?: ReactNode }) => <span className="text-ink-subtle">{children}</span>;

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-ink-muted">{children}</p>;
}

/** "1,234.50 บาท" (+ หน่วยต่อท้ายเช่น "/เดือน") ตัวเลข tabular */
export function Baht({ value, per, strong = false }: { value: MoneyInput; per?: string; strong?: boolean }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className={cn(strong && "font-semibold text-primary")}>{formatBaht(value)}</span>
      <span className="text-ink-muted"> บาท{per}</span>
    </span>
  );
}

/** "01/10/2568 – 31/12/2571"; ขาดวันใดวันหนึ่ง → "ถึง …" / "ตั้งแต่ …" */
export function termLabel(start: string | null, end: string | null, empty = "—"): string {
  if (start && end) return `${formatDmyBE(start)} – ${formatDmyBE(end)}`;
  if (end) return `ถึง ${formatDmyBE(end)}`;
  if (start) return `ตั้งแต่ ${formatDmyBE(start)}`;
  return empty;
}

export const pill = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

/** ป้าย "รอระบุ" (core / port ที่ยังไม่ได้ระบุ) */
export const pendingPill = cn(pill, "h-5 bg-brand-gold/15 px-2 text-primary ring-1 ring-brand-gold ring-inset");

/** 0 → "ต้นฉบับ", n → "ครั้งที่ n" */
export const revisionLabel = (n: number) => (n === 0 ? "ต้นฉบับ" : `ครั้งที่ ${n}`);
