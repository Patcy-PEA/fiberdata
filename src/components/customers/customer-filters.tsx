"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { selectTrigger } from "@/components/dashboard/filters";
import { regionBg } from "@/components/dashboard/tone";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { RegionRef } from "@/lib/customers/compute";
import { CUSTOMER_GROUPS, CUSTOMER_STATUSES } from "@/lib/customers/labels";
import { cn } from "@/lib/utils";

/** ตัวกรองทั้ง 3 กว้างเท่ากันและคงที่ — พอสำหรับข้อความยาวสุด "ผู้ใช้ไฟฟ้าขนานเครื่อง" */
const FILTER_W = "w-[170px]";

const optCls = (on: boolean) => cn("rounded-lg px-3 py-2 text-sm", on && "bg-brand-purple-tint font-semibold text-primary");

/** ตัวกรองเก็บใน URL (?q=&g=&r=&s=) เพื่อแชร์ลิงก์ได้ — ใช้ replace ไม่ให้ประวัติรกตอนพิมพ์ค้นหา */
export function CustomerFilters({ regions }: { regions: RegionRef[] }) {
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

  const group = CUSTOMER_GROUPS.find((g) => g.value === params.get("g"));
  const region = regions.find((r) => r.code === params.get("r"));
  const status = CUSTOMER_STATUSES.find((s) => s.value === params.get("s"));
  const any = !!(params.get("q") || group || region || status);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <label className="relative flex min-w-0 flex-1 basis-60 items-center">
        <span className="sr-only">ค้นหาลูกค้า</span>
        <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="ค้นหาชื่อบริษัท หรือเลขผู้เสียภาษี"
          className="h-10 w-full rounded-control border border-input bg-surface pr-3 pl-10 text-sm text-ink outline-none placeholder:text-ink-subtle hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </label>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`กลุ่มลูกค้า: ${group?.label ?? "ทุกกลุ่ม"}`} className={cn(selectTrigger, FILTER_W)}>
          <span className="truncate">{group?.label ?? "ทุกกลุ่ม"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[min(340px,var(--available-height))] w-[220px] rounded-xl p-1.5 shadow-menu ring-border">
          <DropdownMenuItem className={optCls(!group)} onClick={() => set({ g: null })}>
            ทุกกลุ่ม
          </DropdownMenuItem>
          {CUSTOMER_GROUPS.map((g) => (
            <DropdownMenuItem key={g.value} className={optCls(g.value === group?.value)} onClick={() => set({ g: g.value })}>
              {g.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`เขต: ${region?.code ?? "ทุกเขต"}`} className={cn(selectTrigger, FILTER_W)}>
          {region && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", regionBg(region.index))} />}
          <span className="truncate">{region ? region.code : "ทุกเขต"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[min(340px,var(--available-height))] w-[260px] rounded-xl p-1.5 shadow-menu ring-border">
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
        <DropdownMenuTrigger aria-label={`สถานะ: ${status?.label ?? "ทุกสถานะ"}`} className={cn(selectTrigger, FILTER_W)}>
          <span className="truncate">{status?.label ?? "ทุกสถานะ"}</span> <ChevronDown className="ml-auto size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[min(340px,var(--available-height))] w-[160px] rounded-xl p-1.5 shadow-menu ring-border">
          <DropdownMenuItem className={optCls(!status)} onClick={() => set({ s: null })}>
            ทุกสถานะ
          </DropdownMenuItem>
          {CUSTOMER_STATUSES.map((s) => (
            <DropdownMenuItem key={s.value} className={optCls(s.value === status?.value)} onClick={() => set({ s: s.value })}>
              {s.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* จองที่ไว้เสมอ (ซ่อนแบบ invisible เมื่อไม่มีตัวกรอง) — ช่องค้นหาและ dropdown จะได้ไม่ขยับตอนเลือกตัวกรอง */}
      <button
        type="button"
        disabled={!any}
        aria-hidden={!any}
        tabIndex={any ? 0 : -1}
        onClick={() => {
          setQ("");
          set({ q: null, g: null, r: null, s: null });
        }}
        className={cn(
          "flex min-h-10 items-center gap-1.5 rounded-control px-3 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring",
          !any && "invisible max-sm:hidden",
        )}
      >
        <X className="size-3.5" aria-hidden="true" /> ล้างตัวกรอง
      </button>
    </div>
  );
}
