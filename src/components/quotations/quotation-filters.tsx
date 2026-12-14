"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";

export const TABS = [
  { value: "waiting", label: "รอจัดทำสัญญา" },
  { value: "done", label: "จัดทำสัญญาแล้ว" },
] as const;
export type QuotationTab = (typeof TABS)[number]["value"];

/** ค้นหา + แท็บ รอจัดทำสัญญา/จัดทำสัญญาแล้ว เก็บใน URL (?q=&s=done; ไม่มี s = รอจัดทำ) เหมือนหน้าสถานที่ */
export function QuotationFilters({ tab, counts }: { tab: QuotationTab; counts: Record<QuotationTab, number> }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  useEffect(() => () => clearTimeout(timer.current), []);
  const onSearch = (v: string) => {
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set({ q: v.trim() || null }), 300);
  };

  const any = !!params.get("q");
  const tabHref = (v: QuotationTab) => {
    const next = new URLSearchParams(params.toString());
    if (v === "done") next.set("s", "done");
    else next.delete("s");
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  return (
    <div className="mb-4">
      <nav aria-label="สถานะใบเสนอ" className="mb-3 flex gap-1 border-b border-divider">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={tabHref(t.value)}
            replace
            scroll={false}
            aria-current={t.value === tab ? "page" : undefined}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
              t.value === tab ? "border-primary font-semibold text-primary" : "border-transparent font-medium text-ink-muted hover:text-primary",
            )}
          >
            {t.label}
            <span className={cn("rounded-full px-2 text-xs tabular-nums", t.value === tab ? "bg-brand-purple-tint text-primary" : "bg-ink/5")}>{counts[t.value]}</span>
          </Link>
        ))}
      </nav>
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <label className="relative flex min-w-0 flex-1 basis-60 items-center">
        <span className="sr-only">ค้นหาใบเสนอ</span>
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="ค้นหาชื่อบริษัท หรือเลขที่สัญญา"
          className={cn(
            "h-10 w-full rounded-control border border-input bg-surface pl-10 text-sm text-ink outline-none placeholder:text-ink-subtle hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-search-cancel-button]:hidden",
            any ? "pr-32" : "pr-3",
          )}
        />
        {any && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              set({ q: null });
            }}
            className="absolute right-1 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" aria-hidden="true" /> ล้างตัวกรอง
          </button>
        )}
      </label>

    </div>
    </div>
  );
}
