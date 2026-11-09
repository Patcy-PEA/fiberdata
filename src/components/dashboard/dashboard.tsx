"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { NavIcon } from "@/components/shell/nav-icon";
import type { DashboardView } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { DetailPanel } from "./detail-panel";
import { Filters, selectTrigger, useFilterNav } from "./filters";
import { ICONS, TONE_BG, TONE_CHIP } from "./tone";

const card = "rounded-card border border-border bg-card shadow-card";
const clickCard =
  "transition-[border-color,box-shadow] duration-150 hover:border-brand-purple/30 hover:shadow-card-hover outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const rowBtn =
  "flex w-full rounded-control text-left outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring";

export function Dashboard({ view }: { view: DashboardView }) {
  const [panelKey, setPanelKey] = useState<string | null>(null);
  const { set: setFilter } = useFilterNav();
  const open = (key: string) => () => setPanelKey(key);
  const panel = panelKey ? view.panels[panelKey] ?? null : null;

  return (
    <>
      {/* 1. บรรทัดวันที่ + ขอบเขตที่แสดง */}
      <p className="mb-3.5 flex flex-wrap items-center gap-2 text-[13px] font-medium tracking-[0.04em] text-brand-purple">
        <span aria-hidden="true" className="h-[3px] w-[18px] rounded-sm bg-brand-gold" />
        {view.todayLabel}
        <span aria-hidden="true">·</span>
        <span aria-live="polite">กำลังแสดง {view.scopeLabel}</span>
      </p>

      {/* 2. กล่องข้อมูลเขต */}
      {view.region && (
        <section
          aria-label="ข้อมูลเขตที่เลือก"
          className={cn(card, "mb-4 flex flex-wrap items-center gap-5 border-brand-purple/25 bg-linear-to-r from-brand-purple-soft to-surface to-70% px-[22px] py-[18px]")}
        >
          <div className="flex min-w-0 flex-[1_1_320px] items-center gap-3.5">
            <div className="flex size-[52px] shrink-0 flex-col items-center justify-center rounded-card bg-primary leading-tight text-primary-foreground">
              <span className="text-[11px] opacity-80">เขต</span>
              <span className="text-[15px] font-bold">{view.region.short}</span>
            </div>
            <div className="min-w-0">
              <p className="text-lg font-semibold">
                {view.region.code} {view.region.office}
              </p>
              <p className="mt-0.5 text-[13px] leading-normal text-ink-muted">{view.region.provinces}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {view.region.stats.map((s) => (
              <div key={s.k} className="min-w-24 rounded-control border border-border bg-surface px-3.5 py-2.5">
                <p className="mb-0.5 text-xs text-ink-muted">{s.k}</p>
                <p className="text-[17px] font-semibold">{s.v}</p>
              </div>
            ))}
          </div>
          <button type="button" className={selectTrigger} onClick={() => setFilter({ r: null })}>
            ดูทุกเขต
          </button>
        </section>
      )}

      {/* 3. KPI 5 ใบ */}
      <section aria-label="ตัวเลขสรุป" className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
        {view.kpis.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={open(k.id)}
            aria-haspopup="dialog"
            className={cn(card, clickCard, "px-5 py-[18px] text-left")}
          >
            <span className="mb-3.5 flex items-center gap-2.5">
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", TONE_CHIP[k.tone])}>
                <NavIcon d={ICONS[k.icon]} />
              </span>
              <span className="text-sm text-ink-muted">{k.label}</span>
            </span>
            <span className="mb-2 block text-[28px] font-semibold">{k.value}</span>
            <span className="block text-[13px] text-ink-muted">
              {k.delta && (
                <span className={cn("font-semibold", k.deltaTone === "down" ? "text-danger" : k.deltaTone === "up" ? "text-success" : "text-ink-muted")}>
                  {k.delta}{" "}
                </span>
              )}
              {k.note}
            </span>
          </button>
        ))}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* 4a. รายได้ตามประเภทบริการ */}
          <section className={cn(card, "px-6 py-[22px]")} aria-labelledby="rev-title">
            <div className="mb-[22px] flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="rev-title" className="mb-0.5 text-[17px] font-semibold">
                  รายได้ตามประเภทบริการ
                </h2>
                <p className="text-[13px] text-ink-muted">
                  ยอดเรียกเก็บ {view.periodLabel} (ไม่รวม VAT) · กดแต่ละแถวเพื่อดูรายละเอียด
                </p>
              </div>
              <Filters f={view.filters} />
            </div>

            <ul className="flex flex-col gap-1.5">
              {view.services.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={open(`svc:${s.key}`)}
                    aria-haspopup="dialog"
                    aria-label={`${s.label} ${s.exact} (${s.pct}%)`}
                    className={cn(rowBtn, "-mx-2 grid w-[calc(100%+16px)] grid-cols-[96px_1fr_72px_40px] items-center gap-3.5 px-2 py-2.5 sm:grid-cols-[120px_1fr_84px_44px]")}
                  >
                    <span className="text-sm">{s.label}</span>
                    <span className="block h-2 overflow-hidden rounded-full bg-divider">
                      <span className={cn("block h-full rounded-full", TONE_BG[s.tone])} style={{ width: `${s.pct}%` }} />
                    </span>
                    <span className="text-right text-sm font-semibold">{s.value}</span>
                    <span className="text-right text-[13px] text-ink-muted">{s.pct}%</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-baseline justify-between border-t border-divider pt-4">
              <span className="text-sm font-semibold">
                รวมทั้งหมด{view.filters.period !== "month" && <span className="font-normal text-ink-muted"> · {view.periodLabel}</span>}
              </span>
              <span className="text-xl font-semibold text-primary" title={view.revTotalExact}>
                {view.revTotalExact}
              </span>
            </div>
          </section>

          {/* 4b. อัตราการใช้ core */}
          <section className={cn(card, "px-6 py-[22px]")} aria-labelledby="core-title">
            <div className="mb-[18px] flex items-start justify-between gap-3">
              <div>
                <h2 id="core-title" className="mb-0.5 text-[17px] font-semibold">
                  อัตราการใช้ core ทั้งโครงข่าย
                </h2>
                <p className="text-[13px] text-ink-muted">{view.core.sub}</p>
              </div>
              <p className="text-[26px] font-semibold text-primary">{view.core.pct}</p>
            </div>
            <div role="img" aria-label={view.core.aria} className="mb-4 flex h-3 gap-0.5 overflow-hidden rounded-full">
              {view.core.usedPct > 0 && <div className="bg-primary" style={{ width: `${view.core.usedPct}%` }} />}
              {view.core.pendingPct > 0 && <div className="bg-brand-gold" style={{ width: `${view.core.pendingPct}%` }} />}
              <div className="flex-1 bg-border" />
            </div>
            <div className="grid grid-cols-3 items-end gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
              {[
                { l: "ใช้งาน", v: view.core.inUse, c: "bg-primary" },
                { l: "รอระบุ", v: view.core.pending, c: "bg-brand-gold" },
                { l: "ว่าง", v: view.core.free, c: "bg-input" },
              ].map((x) => (
                <div key={x.l}>
                  <p className="mb-0.5 flex items-center gap-1.5 text-[13px] text-ink-muted">
                    <span aria-hidden="true" className={cn("size-2 rounded-[2px]", x.c)} />
                    {x.l}
                  </p>
                  <p className="text-base font-semibold">{x.v}</p>
                </div>
              ))}
              <button type="button" onClick={open("core")} aria-haspopup="dialog" className={cn(selectTrigger, "col-span-3 justify-center sm:col-span-1")}>
                ดูตามเขต <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {/* 5. ประวัติล่าสุด */}
        <section className={cn(card, "px-6 py-[22px]")} aria-labelledby="hist-title">
          <div className="mb-1.5 flex items-center justify-between">
            <h2 id="hist-title" className="text-[17px] font-semibold">
              ประวัติล่าสุด
            </h2>
            <button
              type="button"
              onClick={open("histAll")}
              aria-haspopup="dialog"
              className="rounded-md px-1 py-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              ดูทั้งหมด
            </button>
          </div>
          {view.history.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">ยังไม่มีประวัติการแก้ไข</p>
          ) : (
            <ul>
              {view.history.map((h) => (
                <li key={h.id} className="border-b border-divider last:border-b-0">
                  <button type="button" onClick={open(`hist:${h.id}`)} aria-haspopup="dialog" className={cn(rowBtn, "-mx-2 w-[calc(100%+16px)] gap-3 rounded-none px-2 py-3.5")}>
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", TONE_CHIP[h.tone])}>
                      <NavIcon d={ICONS[h.icon]} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium">{h.title}</span>
                      <span className="mt-0.5 block text-[13px] text-ink-muted">{h.meta}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <DetailPanel panel={panel} onClose={() => setPanelKey(null)} />
    </>
  );
}
