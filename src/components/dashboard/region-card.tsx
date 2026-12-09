"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { DashboardView } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { ClearFilters, Filters, RegionPicker } from "./filters";
import { regionBg, regionTint, TONE_BG } from "./tone";

/** กล่องย่อยภายในการ์ด — แยกส่วนรายได้กับสัญญาให้ชัด */
const subBox = "min-w-0 rounded-card border border-border bg-surface px-5 py-4";

const rowBtn =
  "flex w-full rounded-control text-left outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring";

/**
 * การ์ดข้อมูลเขต + รายได้ตามประเภทบริการ (ตัวกรองชุดเดียว: เขต/ทุกเขต · รายเดือน/ช่วง/ปี · เดือน · ปี)
 * ตัวเลขทุกส่วนในการ์ดเปลี่ยนตามตัวกรองพร้อมกัน; KPI ด้านบนไม่เปลี่ยน
 */
export function RegionCard({
  view,
  open,
}: {
  view: DashboardView;
  open: (key: string) => () => void;
}) {
  const r = view.region;

  return (
    <section
      aria-labelledby="region-title"
      className={cn("min-w-0 rounded-card border bg-linear-to-b to-surface to-[220px] px-6 py-[22px] shadow-card", r.code ? regionTint(r.index) : "border-brand-purple/25 from-brand-purple-soft")}
    >
      {/* หัวการ์ด: ชื่อ + เลือกเขต */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="region-title" className="mb-0.5 text-lg font-semibold">
            ข้อมูลการใช้บริการ
          </h2>
          <p className="text-sm text-ink-muted">
            ยอดเรียกเก็บ {view.periodLabel} (ไม่รวม VAT)
          </p>
        </div>
      </div>

      {/* เขต */}
      <div className="mb-4 flex items-center gap-3.5">
        <div
          className={cn(
            "flex size-[52px] shrink-0 flex-col items-center justify-center rounded-card leading-tight text-white",
            r.code ? regionBg(r.index) : "bg-primary",
          )}
        >
          <span className="text-xs opacity-80">เขต</span>
          <span
            className={cn("font-bold", r.code ? "text-base" : "text-xs")}
          >
            {r.short}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-lg font-semibold">{r.title}</p>
          <p className="mt-0.5 text-sm leading-normal text-ink-muted">
            {r.provinces}
          </p>
        </div>
      </div>

      {/* ตัวกรอง: เขต · ช่วงเวลา · เดือน · ปี (แถวเดียวกัน) */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RegionPicker f={view.filters} />
        <Filters f={view.filters} />
        <ClearFilters />
      </div>

      {/* ตัวเลขสรุป */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {r.stats.map((s) => (
          <div
            key={s.k}
            className="rounded-control border border-border bg-surface px-3.5 py-2.5"
          >
            <p className="mb-0.5 text-xs text-ink-muted">{s.k}</p>
            <p className="text-lg font-semibold">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-col gap-4">
        {/* รายได้ตามประเภทบริการ — กล่องแยก */}
        <div className={subBox}>
          <h3 className="mb-1 text-base font-semibold" id="rev-title">
            รายได้ตามประเภทบริการ{" "}
            <span className="font-normal text-ink-muted">
              ({view.periodLabel})
            </span>
          </h3>
          <p className="mb-2 text-sm text-ink-muted">
            กดแต่ละแถวเพื่อดูรายละเอียด
          </p>
          <ul className="flex flex-col gap-1">
            {view.services.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={open(`svc:${s.key}`)}
                  aria-haspopup="dialog"
                  aria-label={`${s.label} ${s.full} (${s.pct}%)`}
                  className={cn(
                    rowBtn,
                    "-mx-2 grid w-[calc(100%+16px)] grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-x-3 gap-y-1.5 px-2 py-2 sm:grid-cols-[120px_minmax(0,1fr)_170px_44px]",
                  )}
                >
                  <span className="col-start-1 row-start-1 text-sm">{s.label}</span>
                  <span className="col-span-3 row-start-2 block h-2 overflow-hidden rounded-full bg-divider sm:col-span-1 sm:col-start-2 sm:row-start-1">
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        TONE_BG[s.tone],
                      )}
                      style={{ width: `${s.pct}%` }}
                    />
                  </span>
                  <span className="col-start-2 row-start-1 text-right text-sm font-semibold whitespace-nowrap tabular-nums sm:col-start-3">
                    {s.full}
                  </span>
                  <span className="col-start-3 row-start-1 text-right text-sm text-ink-muted tabular-nums sm:col-start-4">
                    {s.pct}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-divider pt-3">
            <span className="text-sm font-semibold whitespace-nowrap">รวมทั้งหมด</span>
            <span className="text-lg font-semibold whitespace-nowrap text-primary tabular-nums sm:text-2xl">
              {view.revTotalFull}
            </span>
          </div>
        </div>

        {/* สัญญาในเขต (3 รายการแรก) — กล่องแยก, "ดูทั้งหมด" มุมขวาล่าง */}
        <div className={subBox}>
          <h3 className="mb-1 text-base font-semibold">
            {r.code ? `สัญญาเขต ${r.code}` : "สัญญาทุกเขต"} ({r.contractCount})
          </h3>
          <p className="mb-1 text-sm text-ink-muted">
            3 อันดับแรกตามค่าบริการต่อเดือน
          </p>
          {r.topContracts.length === 0 ? (
            <p className="py-3 text-sm text-ink-muted">
              ยังไม่มีสัญญาในขอบเขตนี้
            </p>
          ) : (
            <ul>
              {r.topContracts.map((c) => (
                <li
                  key={c.label}
                  className="border-b border-divider py-2.5 last:border-b-0"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-sm font-medium">
                      {c.href ? (
                        <Link
                          href={c.href}
                          className="rounded-sm text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {c.label}
                        </Link>
                      ) : (
                        c.label
                      )}
                    </span>
                    <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                      {c.value}
                    </span>
                  </div>
                  {c.label2 && (
                    <p className="mt-0.5 truncate text-sm" title={c.label2}>
                      {c.label2}
                    </p>
                  )}
                  {c.sub && (
                    <p className="mt-0.5 text-sm text-ink-muted">{c.sub}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {r.contractCount > 0 && (
            <div className="mt-2 flex justify-end border-t border-divider pt-2">
              <button
                type="button"
                onClick={open("scopeContracts")}
                aria-haspopup="dialog"
                className="flex items-center gap-0.5 rounded-md px-1 py-1.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                ดูทั้งหมด ({r.contractCount}){" "}
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
