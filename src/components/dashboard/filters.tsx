"use client";

import { ChevronDown } from "lucide-react";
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
  "flex min-h-10 items-center gap-2 rounded-control border border-input bg-surface pr-3 pl-3.5 text-sm text-ink transition-colors outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-expanded:border-brand-purple/40";

const optCls = (on: boolean) =>
  cn("rounded-lg px-3 py-2 text-sm whitespace-nowrap", on && "bg-brand-purple-tint font-semibold text-primary");

export function Filters({ f }: { f: DashboardView["filters"] }) {
  const { set, pending } = useFilterNav();
  const region = f.regions.find((r) => r.code === f.regionCode);

  return (
    <div className={cn("flex flex-wrap gap-2", pending && "opacity-60")} aria-busy={pending}>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`เดือน: ${MONTHS_TH[f.month - 1]}`} className={selectTrigger}>
          {MONTHS_TH[f.month - 1]} <ChevronDown className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="grid w-[220px] grid-cols-3 gap-0.5 rounded-xl p-1.5 shadow-menu ring-border">
          {MONTHS_TH.slice(0, f.maxMonth[f.year]).map((label, i) => (
            <DropdownMenuItem key={label} className={optCls(i + 1 === f.month)} onClick={() => set({ m: String(i + 1) })}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`ปี: ${f.year}`} className={selectTrigger}>
          {f.year} <ChevronDown className="size-3.5" aria-hidden="true" />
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

      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`เขต: ${region ? region.code : "ทุกเขต"}`} className={selectTrigger}>
          {region ? `${region.code} ${region.office}` : "ทุกเขต (12 เขต)"} <ChevronDown className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[340px] w-[260px] rounded-xl p-1.5 shadow-menu ring-border">
          <DropdownMenuItem className={optCls(!region)} onClick={() => set({ r: null })}>
            ทุกเขต (12 เขต)
          </DropdownMenuItem>
          {f.regions.map((r) => (
            <DropdownMenuItem key={r.code} className={optCls(r.code === f.regionCode)} onClick={() => set({ r: r.code })}>
              {r.code} {r.office}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
