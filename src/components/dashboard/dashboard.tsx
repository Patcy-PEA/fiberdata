"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { NavIcon } from "@/components/shell/nav-icon";
import type { DashboardView } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { DetailPanel } from "./detail-panel";
import { selectTrigger } from "./filters";
import { RegionCard } from "./region-card";
import { ICONS, TONE_CHIP } from "./tone";

const card = "rounded-card border border-border bg-card shadow-card";
const clickCard =
  "transition-[border-color,box-shadow] duration-150 hover:border-brand-purple/30 hover:shadow-card-hover outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const rowBtn =
  "flex w-full rounded-control text-left outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring";

export function Dashboard({ view }: { view: DashboardView }) {
  const [panelKey, setPanelKey] = useState<string | null>(null);
  const open = (key: string) => () => setPanelKey(key);
  const panel = panelKey ? (view.panels[panelKey] ?? null) : null;

  return (
    <>
      {/* 1. บรรทัดวันที่ + ขอบเขตที่แสดง */}
      <p className="mb-3.5 flex flex-wrap items-center gap-2 text-sm font-medium tracking-[0.04em] text-brand-purple">
        <span
          aria-hidden="true"
          className="h-[3px] w-[18px] rounded-sm bg-brand-gold"
        />
        {view.todayLabel}
        <span aria-hidden="true">·</span>
        <span>{view.scopeLabel}</span>
      </p>

      {/* 3. KPI 5 ใบ */}
      <section
        aria-label="ตัวเลขสรุป"
        className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4"
      >
        {view.kpis.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={open(k.id)}
            aria-haspopup="dialog"
            className={cn(card, clickCard, "flex flex-col px-5 py-[18px] text-left")}
          >
            {/* ชื่อการ์ดจองพื้นที่ 2 บรรทัดเท่ากันทุกใบ → ตัวเลขใหญ่อยู่แนวเดียวกัน */}
            <span className="mb-3 flex min-h-10 items-center gap-2.5">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-control",
                  TONE_CHIP[k.tone],
                )}
              >
                <NavIcon d={ICONS[k.icon]} />
              </span>
              <span className="line-clamp-2 text-sm leading-5 text-ink-muted">{k.label}</span>
            </span>
            <span className="mb-2 block text-[32px] leading-tight font-semibold tabular-nums">
              {(() => {
                // "2.53 ล้านบาท" → ตัวเลขใหญ่ + หน่วยเล็ก ให้พอดีการ์ด
                const m = /^(.*?)\s+((?:ล้าน)?บาท)$/.exec(k.value);
                return m ? (
                  <>
                    {m[1]}{" "}
                    <span className="text-base font-medium text-ink-muted">{m[2]}</span>
                  </>
                ) : (
                  k.value
                );
              })()}
            </span>
            <span className="block text-sm text-ink-muted">
              {k.delta && (
                <span
                  className={cn(
                    "font-semibold",
                    k.deltaTone === "down"
                      ? "text-danger"
                      : k.deltaTone === "up"
                        ? "text-success"
                        : "text-ink-muted",
                  )}
                >
                  {k.delta}{" "}
                </span>
              )}
              {k.note}
            </span>
          </button>
        ))}
      </section>

      {/* ข้อมูลเขต + รายได้ตามประเภทบริการ (ตัวกรองชุดเดียว) เต็มความกว้าง
          ด้านล่าง: การใช้ core ทั้งโครงข่าย | ประวัติล่าสุด */}
      <div className="flex flex-col gap-5">
        <RegionCard view={view} open={open} />

        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
          {/* อัตราการใช้ core (ทั้งโครงข่าย) */}
          <section
            className={cn(card, "min-w-0 px-6 py-[22px]")}
            aria-labelledby="core-title"
          >
            <div className="mb-[18px] flex items-start justify-between gap-3">
              <div>
                <h2
                  id="core-title"
                  className="mb-0.5 text-lg font-semibold"
                >
                  อัตราการใช้ core ทั้งโครงข่าย
                </h2>
                <p className="text-sm text-ink-muted">{view.core.sub}</p>
              </div>
              <p className="text-2xl font-semibold text-primary">
                {view.core.pct}
              </p>
            </div>
            <div
              role="img"
              aria-label={view.core.aria}
              className="mb-4 flex h-3 gap-0.5 overflow-hidden rounded-full"
            >
              {view.core.usedPct > 0 && (
                <div
                  className="bg-primary"
                  style={{ width: `${view.core.usedPct}%` }}
                />
              )}
              {view.core.pendingPct > 0 && (
                <div
                  className="bg-brand-gold"
                  style={{ width: `${view.core.pendingPct}%` }}
                />
              )}
              <div className="flex-1 bg-border" />
            </div>
            <div className="grid grid-cols-3 items-end gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
              {[
                { l: "ใช้งาน", v: view.core.inUse, c: "bg-primary" },
                { l: "รอระบุ", v: view.core.pending, c: "bg-brand-gold" },
                { l: "ว่าง", v: view.core.free, c: "bg-input" },
              ].map((x) => (
                <div key={x.l}>
                  <p className="mb-0.5 flex items-center gap-1.5 text-sm text-ink-muted">
                    <span
                      aria-hidden="true"
                      className={cn("size-2 rounded-[2px]", x.c)}
                    />
                    {x.l}
                  </p>
                  <p className="text-base font-semibold">{x.v}</p>
                </div>
              ))}
              <button
                type="button"
                onClick={open("core")}
                aria-haspopup="dialog"
                className={cn(
                  selectTrigger,
                  "col-span-3 justify-center sm:col-span-1",
                )}
              >
                ดูตามเขต{" "}
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* ประวัติล่าสุด */}
          <section
            className={cn(card, "px-6 py-[22px]")}
            aria-labelledby="hist-title"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <h2 id="hist-title" className="text-lg font-semibold">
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
              <p className="py-8 text-center text-sm text-ink-muted">
                ยังไม่มีประวัติการแก้ไข
              </p>
            ) : (
              <ul>
                {view.history.map((h) => (
                  <li
                    key={h.id}
                    className="border-b border-divider last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={open(`hist:${h.id}`)}
                      aria-haspopup="dialog"
                      className={cn(
                        rowBtn,
                        "-mx-2 w-[calc(100%+16px)] gap-3 rounded-none px-2 py-3.5",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-control",
                          TONE_CHIP[h.tone],
                        )}
                      >
                        <NavIcon d={ICONS[h.icon]} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-medium">
                          {h.title}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-muted">
                          {h.meta}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <DetailPanel panel={panel} onClose={() => setPanelKey(null)} onNavigate={setPanelKey} />
    </>
  );
}
