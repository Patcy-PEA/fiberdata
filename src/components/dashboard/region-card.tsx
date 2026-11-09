"use client";

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DashboardView } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { selectTrigger, useFilterNav } from "./filters";
import { regionBg } from "./tone";

/** การ์ดข้อมูลเขต — แสดงตลอด เลือกเขตเองได้ (?rc=) ไม่ผูกกับตัวกรองการ์ดรายได้ */
export function RegionCard({ region, regions, className }: { region: DashboardView["region"]; regions: DashboardView["filters"]["regions"]; className?: string }) {
  const { set, pending } = useFilterNav();

  return (
    <section
      aria-labelledby="region-title"
      aria-busy={pending}
      className={cn(
        "rounded-card border border-brand-purple/25 bg-linear-to-b from-brand-purple-soft to-surface to-40% px-6 py-[22px] shadow-card",
        pending && "opacity-70",
        className,
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="region-title" className="mb-0.5 text-[17px] font-semibold">
            ข้อมูลเขต
          </h2>
          <p className="text-[13px] text-ink-muted">ข้อมูล ณ {region.monthLabel}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`เลือกเขต: ${region.code}`} className={selectTrigger}>
            <span aria-hidden="true" className={cn("size-2.5 rounded-full", regionBg(region.index))} />
            {region.code} <ChevronDown className="size-3.5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[min(340px,var(--available-height))] w-[240px] rounded-xl p-1.5 shadow-menu ring-border">
            {regions.map((r) => (
              <DropdownMenuItem
                key={r.code}
                onClick={() => set({ rc: r.code })}
                className={cn("gap-2.5 rounded-lg px-3 py-2 text-sm", r.code === region.code && "bg-brand-purple-tint font-semibold text-primary")}
              >
                <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", regionBg(r.index))} />
                {r.code} {r.office}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mb-4 flex items-center gap-3.5">
        <div className={cn("flex size-[52px] shrink-0 flex-col items-center justify-center rounded-card leading-tight text-white", regionBg(region.index))}>
          <span className="text-[11px] opacity-80">เขต</span>
          <span className="text-[15px] font-bold">{region.short}</span>
        </div>
        <div className="min-w-0">
          <p className="text-lg font-semibold">
            {region.code} {region.office}
          </p>
          <p className="mt-0.5 text-[13px] leading-normal text-ink-muted">{region.provinces}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {region.stats.map((s) => (
          <div key={s.k} className="rounded-control border border-border bg-surface px-3.5 py-2.5">
            <p className="mb-0.5 text-xs text-ink-muted">{s.k}</p>
            <p className="text-[17px] font-semibold">{s.v}</p>
          </div>
        ))}
      </div>

      <p className="mt-5 mb-1 text-sm font-semibold">สัญญาในเขต ({region.contracts.length})</p>
      {region.contracts.length === 0 ? (
        <p className="py-3 text-sm text-ink-muted">ยังไม่มีสัญญาในเขตนี้</p>
      ) : (
        <ul>
          {region.contracts.map((c) => (
            <li key={c.label} className="border-b border-divider py-2.5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-sm font-medium">{c.label}</span>
                <span className="text-sm font-semibold whitespace-nowrap">{c.value}</span>
              </div>
              {c.label2 && <p className="mt-0.5 text-sm">{c.label2}</p>}
              {c.sub && <p className="mt-0.5 text-[13px] text-ink-muted">{c.sub}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
