"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { selectTrigger } from "@/components/dashboard/filters";
import { regionBg } from "@/components/dashboard/tone";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { BandwidthDeviceKind } from "@/generated/prisma/enums";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import type { RegionRef } from "@/lib/customers/compute";
import { cn } from "@/lib/utils";

const FILTER_W = "w-[170px] max-sm:w-auto max-sm:flex-1 max-sm:basis-[40%]";
const optCls = (on: boolean) => cn("rounded-lg px-3 py-2 text-sm", on && "bg-brand-purple-tint font-semibold text-primary");
const menuCls = "max-h-[min(340px,var(--available-height))] rounded-xl p-1.5 shadow-menu ring-border";

/** ตัวกรองหน้า Bandwidth เก็บใน URL (?q=&r=&k=&contract=) เหมือนหน้า Fiber optic */
export function DeviceFilters({ regions }: { regions: RegionRef[] }) {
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
  const kind = (Object.keys(DEVICE_KIND_LABEL) as BandwidthDeviceKind[]).find((k) => k === params.get("k"));
  const any = !!(params.get("q") || region || kind || params.get("contract"));

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <label className="relative flex min-w-0 flex-1 basis-60 items-center">
        <span className="sr-only">ค้นหาอุปกรณ์</span>
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="ค้นหาอุปกรณ์ สถานที่ คู่สัญญา ระบบงาน หรือเลขที่สัญญา"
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
              set({ q: null, r: null, k: null, contract: null });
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
            ทุกเขต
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
        <DropdownMenuTrigger aria-label={`ชนิดอุปกรณ์: ${kind ? DEVICE_KIND_LABEL[kind] : "ทุกชนิด"}`} className={cn(selectTrigger, "w-[230px] max-sm:w-auto max-sm:flex-1 max-sm:basis-[40%]")}>
          <span className="truncate">{kind ? DEVICE_KIND_LABEL[kind] : "ทุกชนิดอุปกรณ์"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn(menuCls, "w-[240px]")}>
          <DropdownMenuItem className={optCls(!kind)} onClick={() => set({ k: null })}>
            ทุกชนิดอุปกรณ์
          </DropdownMenuItem>
          {(Object.keys(DEVICE_KIND_LABEL) as BandwidthDeviceKind[]).map((k) => (
            <DropdownMenuItem key={k} className={optCls(k === kind)} onClick={() => set({ k })}>
              {DEVICE_KIND_LABEL[k]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
