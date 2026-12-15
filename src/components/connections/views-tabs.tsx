import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/quotations", label: "ใบเสนอค่าบริการ" },
  { href: "/quotations/connections", label: "ใบยืนยันการเชื่อมต่อ" },
] as const;

/** สลับมุมมองในหัวข้อใบเสนอ: ใบเสนอ ⇄ ใบยืนยันการเชื่อมต่อ (ขั้นตอนก่อนทำใบเสนอ) */
export function ViewTabs({ active, waiting = 0 }: { active: "quotations" | "connections"; waiting?: number }) {
  return (
    <nav aria-label="มุมมองใบเสนอ" className="mb-4 inline-flex gap-1 rounded-xl border border-divider bg-surface p-1">
      {TABS.map((t, i) => {
        const on = (i === 0) === (active === "quotations");
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn("inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-primary text-primary-foreground" : "text-ink-muted hover:bg-muted hover:text-primary")}
          >
            {t.label}
            {i === 1 && waiting > 0 && <span className={cn("rounded-full px-2 text-xs tabular-nums", on ? "bg-white/20" : "bg-brand-gold/30 text-primary")}>{waiting}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
