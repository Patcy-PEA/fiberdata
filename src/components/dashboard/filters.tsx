"use client";

import { ChevronDown, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MONTHS_TH } from "@/lib/dashboard/format";
import type { DashboardView } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { regionBg } from "./tone";

/** ตัวกรองเก็บใน URL (?y=2569&m=11&r=กฟฉ.3) เพื่อแชร์ลิงก์ได้ และมีผลกับทั้งหน้า */
export function useFilterNav() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };
  return { set, pending };
}

export const selectTrigger =
  "flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-control border border-input bg-surface pr-3 pl-3.5 text-sm text-ink transition-colors outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-expanded:border-brand-purple/40";

const optCls = (on: boolean) =>
  cn("rounded-lg px-3 py-2 text-sm whitespace-nowrap", on && "bg-brand-purple-tint font-semibold text-primary");

const PERIODS = [
  { key: "month", label: "รายเดือน" },
  { key: "range", label: "ช่วงเดือน" },
  { key: "year", label: "ทั้งปี" },
] as const;

function MonthPicker({
  label,
  value,
  max,
  onPick,
}: {
  label: string;
  value: number;
  max: number;
  onPick: (m: number) => void;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label={`${label}: ${MONTHS_TH[value - 1]}`} className={cn(selectTrigger, "w-[84px]")}>
        {MONTHS_TH[value - 1]} <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="grid w-[220px] grid-cols-3 gap-0.5 rounded-xl p-1.5 shadow-menu ring-border">
        {MONTHS_TH.slice(0, max).map((m, i) => (
          <DropdownMenuItem key={m} className={optCls(i + 1 === value)} onClick={() => onPick(i + 1)}>
            {m}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Filters({ f }: { f: DashboardView["filters"] }) {
  const { set, pending } = useFilterNav();
  const max = f.maxMonth[f.year];
  const periodLabel = PERIODS.find((p) => p.key === f.period)!.label;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-60")} aria-busy={pending}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`ช่วงข้อมูล: ${periodLabel}`} className={cn(selectTrigger, "w-[116px]")}>
          {periodLabel} <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[140px] rounded-xl p-1.5 shadow-menu ring-border">
          {PERIODS.map((p) => (
            <DropdownMenuItem
              key={p.key}
              className={optCls(p.key === f.period)}
              onClick={() =>
                set({
                  p: p.key === "month" ? null : p.key,
                  // ช่วงเดือนเริ่มต้น: ม.ค. – เดือนที่เลือกอยู่
                  f: p.key === "range" ? String(f.period === "range" ? f.fromMonth : 1) : null,
                })
              }
            >
              {p.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {f.period === "month" && <MonthPicker label="เดือน" value={f.month} max={max} onPick={(m) => set({ m: String(m) })} />}

      {f.period === "range" && (
        <span className="flex items-center gap-1.5">
          {/* เลือกเดือนเริ่มหลังเดือนสิ้นสุด (หรือกลับกัน) → เลื่อนอีกฝั่งตาม เพื่อไม่ให้ช่วงกลับด้าน */}
          <MonthPicker
            label="ตั้งแต่เดือน"
            value={f.fromMonth}
            max={max}
            onPick={(m) => set({ f: String(m), ...(m > f.toMonth ? { m: String(m) } : { m: String(f.toMonth) }) })}
          />
          <span aria-hidden="true" className="text-ink-muted">
            –
          </span>
          <MonthPicker
            label="ถึงเดือน"
            value={f.toMonth}
            max={max}
            onPick={(m) => set({ m: String(m), f: String(Math.min(m, f.fromMonth)) })}
          />
        </span>
      )}

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger aria-label={`ปี: ${f.year}`} className={cn(selectTrigger, "w-[88px]")}>
          {f.year} <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[120px] rounded-xl p-1.5 shadow-menu ring-border">
          {f.years.map((y) => (
            <DropdownMenuItem
              key={y}
              className={optCls(y === f.year)}
              onClick={() => set({ y: String(y), m: String(Math.min(f.month, f.maxMonth[y])) })}
            >
              {y}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** ล้างตัวกรองกลับเป็นค่าเริ่มต้น (ทุกเขต · รายเดือน · เดือน/ปีล่าสุด) — แสดงเฉพาะตอนมีตัวกรองค้างอยู่ใน URL */
export function ClearFilters() {
  const { set, pending } = useFilterNav();
  const params = useSearchParams();
  const active = ["r", "p", "m", "f", "y"].some((k) => params.has(k));
  if (!active) return null;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => set({ r: null, p: null, m: null, f: null, y: null })}
      className="flex min-h-10 items-center gap-1.5 rounded-control px-2.5 text-sm text-ink-muted outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      <X className="size-3.5" aria-hidden="true" />
      ล้างตัวกรอง
    </button>
  );
}

/** เลือก ทุกเขต (ค่าเริ่มต้น) หรือรายเขต — ใช้ ?r= ร่วมกับการ์ดข้อมูลเขตและรายได้ตามประเภทบริการ */
export function RegionPicker({ f }: { f: DashboardView["filters"] }) {
  const { set, pending } = useFilterNav();
  const region = f.regions.find((r) => r.code === f.regionCode);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`เขต: ${region ? region.code : "ทุกเขต"}`}
        aria-busy={pending}
        className={cn(selectTrigger, "w-[236px]", pending && "opacity-60")}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", region ? regionBg(region.index) : "bg-primary")} />
          <span className="truncate">{region ? `${region.code} ${region.office}` : "ทุกเขต"}</span>
        </span>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(340px,var(--available-height))] w-[260px] rounded-xl p-1.5 shadow-menu ring-border">
        <DropdownMenuItem className={cn(optCls(!region), "gap-2.5")} onClick={() => set({ r: null })}>
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-primary" />
          ทุกเขต (12 เขต)
        </DropdownMenuItem>
        {f.regions.map((r) => (
          <DropdownMenuItem key={r.code} className={cn(optCls(r.code === f.regionCode), "gap-2.5")} onClick={() => set({ r: r.code })}>
            <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", regionBg(r.index))} />
            {r.code} {r.office}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
