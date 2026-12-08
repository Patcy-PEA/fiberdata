"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { selectTrigger } from "@/components/dashboard/filters";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const STATUSES = [
  { value: "waiting", label: "รอทำสัญญา" },
  { value: "done", label: "ทำสัญญาแล้ว" },
] as const;
const optCls = (on: boolean) => cn("rounded-lg px-3 py-2 text-sm", on && "bg-brand-purple-tint font-semibold text-primary");

/** ตัวกรองหน้าใบเสนอเก็บใน URL (?q=&s=) เหมือนหน้าสถานที่ */
export function QuotationFilters() {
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

  const status = STATUSES.find((s) => s.value === params.get("s"));
  const any = !!(params.get("q") || status);

  return (
    <div className={cn("mb-4 flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <label className="relative flex min-w-0 flex-1 basis-60 items-center">
        <span className="sr-only">ค้นหาใบเสนอ</span>
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="ค้นหาชื่อบริษัท เลขที่หนังสือ หรือเลขที่สัญญา"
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
              set({ q: null, s: null });
            }}
            className="absolute right-1 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" aria-hidden="true" /> ล้างตัวกรอง
          </button>
        )}
      </label>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`สถานะ: ${status?.label ?? "ทุกสถานะ"}`} className={cn(selectTrigger, "w-[170px] max-sm:w-auto max-sm:flex-1 max-sm:basis-[40%]")}>
          <span className="truncate">{status?.label ?? "ทุกสถานะ"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[200px] rounded-xl p-1.5 shadow-menu ring-border">
          <DropdownMenuItem className={optCls(!status)} onClick={() => set({ s: null })}>
            ทุกสถานะ
          </DropdownMenuItem>
          {STATUSES.map((s) => (
            <DropdownMenuItem key={s.value} className={optCls(s.value === status?.value)} onClick={() => set({ s: s.value })}>
              {s.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
