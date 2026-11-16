"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { selectTrigger } from "@/components/dashboard/filters";
import { regionBg } from "@/components/dashboard/tone";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { RegionRef } from "@/lib/fiber/compute";
import { CABLE_NONE, CABLE_TYPES, USAGE_FILTERS } from "@/lib/fiber/labels";
import { cn } from "@/lib/utils";

/** ตัวกรองทั้ง 3 กว้างเท่ากันและคงที่ — พอสำหรับข้อความยาวสุด "ยังไม่มีการใช้งาน" */
const FILTER_W = "w-[170px] max-sm:w-auto max-sm:flex-1 max-sm:basis-[40%]"; // จอแคบ: แบ่งแถวละ 2 ช่อง ไม่เรียงทีละช่อง

const optCls = (on: boolean) => cn("rounded-lg px-3 py-2 text-sm", on && "bg-brand-purple-tint font-semibold text-primary");
const menuCls = "max-h-[min(340px,var(--available-height))] rounded-xl p-1.5 shadow-menu ring-border";

const CABLE_OPTIONS = [...CABLE_TYPES.map((c) => ({ value: c.value as string, label: c.label })), { value: CABLE_NONE, label: "ไม่ระบุชนิดสาย" }];

/** ตัวกรองเก็บใน URL (?q=&r=&c=&u=) เพื่อแชร์ลิงก์ได้ — ใช้ replace ไม่ให้ประวัติรกตอนพิมพ์ค้นหา */
export function SegmentFilters({ regions }: { regions: RegionRef[] }) {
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

  const region = regions.find((r) => r.code === params.get("r"));
  const cable = CABLE_OPTIONS.find((c) => c.value === params.get("c"));
  const usage = USAGE_FILTERS.find((u) => u.value === params.get("u"));
  const any = !!(params.get("q") || region || cable || usage);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <label className="relative flex min-w-0 flex-1 basis-60 items-center">
        <span className="sr-only">ค้นหาเส้นทาง</span>
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="ค้นหาต้นทาง ปลายทาง จังหวัด หรือคู่สัญญา"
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
              set({ q: null, r: null, c: null, u: null });
            }}
            className="absolute right-1 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" aria-hidden="true" /> ล้างตัวกรอง
          </button>
        )}
      </label>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`เขต: ${region?.code ?? "ทุกเขต"}`} className={cn(selectTrigger, FILTER_W)}>
          {region && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", regionBg(region.index))} />}
          <span className="truncate">{region ? region.code : "ทุกเขต"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={cn(menuCls, "w-[260px]")}>
          <DropdownMenuItem className={optCls(!region)} onClick={() => set({ r: null })}>
            ทุกเขต (12 เขต)
          </DropdownMenuItem>
          {regions.map((r) => (
            <DropdownMenuItem key={r.code} className={cn(optCls(r.code === region?.code), "gap-2.5")} onClick={() => set({ r: r.code })}>
              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", regionBg(r.index))} />
              {r.code} {r.office}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`ชนิดสาย: ${cable?.label ?? "ทุกชนิดสาย"}`} className={cn(selectTrigger, FILTER_W)}>
          <span className="truncate">{cable?.label ?? "ทุกชนิดสาย"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={cn(menuCls, "w-[200px]")}>
          <DropdownMenuItem className={optCls(!cable)} onClick={() => set({ c: null })}>
            ทุกชนิดสาย
          </DropdownMenuItem>
          {CABLE_OPTIONS.map((c) => (
            <DropdownMenuItem key={c.value} className={optCls(c.value === cable?.value)} onClick={() => set({ c: c.value })}>
              {c.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`การใช้งาน: ${usage?.label ?? "ทุกสถานะ"}`} className={cn(selectTrigger, FILTER_W)}>
          <span className="truncate">{usage?.label ?? "ทุกสถานะ"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn(menuCls, "w-[200px]")}>
          <DropdownMenuItem className={optCls(!usage)} onClick={() => set({ u: null })}>
            ทุกสถานะ
          </DropdownMenuItem>
          {USAGE_FILTERS.map((u) => (
            <DropdownMenuItem key={u.value} className={optCls(u.value === usage?.value)} onClick={() => set({ u: u.value })}>
              {u.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
