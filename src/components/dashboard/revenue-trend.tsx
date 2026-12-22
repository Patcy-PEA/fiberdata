"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { RevenueTrend as Trend, TrendPoint } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { TONE_BG } from "./tone";

const seg =
  "min-h-10 rounded-[10px] px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const iconBtn =
  "flex size-10 items-center justify-center rounded-control border border-border bg-surface text-ink outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

/**
 * กราฟแนวโน้มรายได้ (ทุกเขต · ขอบเขตเดียวกับ KPI) — แท่งซ้อนตามประเภทบริการ
 * รายปี: กดแท่ง = ดูสรุปปีนั้น · สลับเป็นรายเดือนด้วยปุ่มมุมบน · รายเดือน: เลือกปี + เส้นประ = ยอดเดือนเดียวกันของปีก่อน
 */
export function RevenueTrend({ trend }: { trend: Trend }) {
  const years = trend.years.map((y) => Number(y.key));
  const [mode, setMode] = useState<"year" | "month">("year");
  const [year, setYear] = useState(years.at(-1)!);
  const [sel, setSel] = useState<string | null>(null);
  const [compare, setCompare] = useState(true);
  // ชี้/โฟกัสกลุ่มบริการ (จากคำอธิบายสีหรือส่วนของแท่ง) → กลุ่มนั้นเด่น ที่เหลือจาง
  const [hi, setHi] = useState<string | null>(null);

  const points: (TrendPoint | null)[] = mode === "year" ? trend.years : trend.months[year];
  const filled = points.filter((p): p is TrendPoint => !!p);
  const cur = filled.find((p) => p.key === sel) ?? filled.at(-1)!;
  const showGhost = mode === "month" && compare;

  const max = Math.max(...filled.map((p) => Math.max(p.total, showGhost ? (p.prev ?? 0) : 0)), 1);
  const [div, unit, dp] = max >= 1_000_000 ? [1_000_000, "ล้านบาท", 2] : [1_000, "พันบาท", 1];
  const num = (v: number) => (v / div).toFixed(dp);
  const h = (v: number) => `${(v / max) * 100}%`;

  const curYear = Number(cur.key.slice(0, 4));
  const prevLabel = mode === "year" ? `ปี ${curYear - 1}` : `${cur.label} ${year - 1}`;
  const title = mode === "year" ? `ปี ${cur.key}` : `${cur.label} ${year}`;
  const go = (m: "year" | "month", y = year) => {
    setMode(m);
    setYear(y);
    setSel(null);
  };

  return (
    <section aria-labelledby="trend-title" className="min-w-0 rounded-card border border-border bg-card px-4 py-[22px] shadow-card sm:px-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="trend-title" className="mb-0.5 text-lg font-semibold">
            แนวโน้มรายได้
          </h2>
          <p className="text-sm text-ink-muted">ทุกเขต · ยอดเรียกเก็บ (ไม่รวม VAT) · กดแท่งเพื่อดูและเปรียบเทียบ</p>
        </div>
        <div role="group" aria-label="มุมมองกราฟ" className="inline-flex rounded-control border border-border bg-surface p-0.5">
          {(["year", "month"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => go(m)}
              className={cn(seg, mode === m ? "bg-primary text-primary-foreground" : "text-ink-muted hover:bg-brand-purple-soft")}
            >
              {m === "year" ? "รายปี" : "รายเดือน"}
            </button>
          ))}
        </div>
      </div>

      {/* รายเดือน: เลือกปี + เปิด/ปิดเส้นเทียบปีก่อน */}
      {mode === "month" && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="ปีก่อนหน้า" disabled={year <= years[0]} onClick={() => go("month", year - 1)} className={iconBtn}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="min-w-14 text-center text-base font-semibold tabular-nums">{year}</span>
            <button type="button" aria-label="ปีถัดไป" disabled={year >= years.at(-1)!} onClick={() => go("month", year + 1)} className={iconBtn}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare((v) => !v)}
            className="flex min-h-10 items-center gap-2 rounded-control px-2 text-sm outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span aria-hidden="true" className={cn("h-0 w-5 border-t-2 border-dashed", compare ? "border-ink" : "border-ink-subtle")} />
            เทียบกับปี {year - 1}
          </button>
        </div>
      )}

      {/* กราฟ */}
      <p className="mb-1 text-xs text-ink-muted">หน่วย: {unit}</p>
      <div role="group" aria-label={mode === "year" ? "รายได้รายปี" : `รายได้รายเดือน ปี ${year}`} className={cn("flex h-[230px] items-stretch", mode === "year" ? "gap-2 sm:gap-3" : "gap-1 sm:gap-2")}>
        {points.map((p, i) =>
          p ? (
            <button
              key={p.key}
              type="button"
              aria-pressed={p.key === cur.key}
              aria-label={`${p.label.replace("\n", " ")} ${p.text}${p.delta ? ` (${p.delta} จากปีก่อน)` : ""}`}
              onClick={() => setSel(p.key)}
              className="group flex h-full min-w-0 flex-1 cursor-pointer flex-col rounded-md pt-5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="relative block w-full flex-1 border-b border-border">
                <span
                  className={cn(
                    "absolute inset-x-0 mx-auto flex w-full max-w-[52px] flex-col-reverse overflow-hidden rounded-t-md transition-opacity duration-150",
                    p.key === cur.key ? "opacity-100" : "opacity-70 group-hover:opacity-100",
                  )}
                  style={{ bottom: 0, height: h(p.total), minHeight: p.total > 0 ? 3 : 0 }}
                >
                  {trend.groups.map((g, gi) => (
                    <span
                      key={g.key}
                      onMouseEnter={() => setHi(g.key)}
                      onMouseLeave={() => setHi(null)}
                      title={`${g.label} ${p.partTexts[gi]}`}
                      className={cn("block border-t border-surface transition-[filter,opacity] duration-150 first:border-t-0", TONE_BG[g.tone], hi && hi !== g.key && "opacity-45", hi === g.key && "saturate-150")}
                      style={{ height: `${p.total ? (p.parts[gi] / p.total) * 100 : 0}%` }}
                    />
                  ))}
                </span>
                {showGhost && p.prev !== null && (
                  <span aria-hidden="true" className="absolute inset-x-0 mx-auto w-full max-w-[60px] border-t-2 border-dashed border-ink" style={{ bottom: h(p.prev) }} />
                )}
                {(mode === "year" || p.key === cur.key) && (
                  <span
                    aria-hidden="true"
                    className={cn("absolute inset-x-0 text-center text-xs tabular-nums", p.key === cur.key ? "font-semibold text-ink" : "text-ink-muted")}
                    style={{ bottom: `calc(${h(p.total)} + 4px)` }}
                  >
                    {num(p.total)}
                  </span>
                )}
              </span>
              <span aria-hidden="true" className={cn("mt-1.5 block text-center text-[11px] tracking-tight whitespace-pre-line sm:text-xs sm:tracking-normal", p.key === cur.key ? "font-semibold text-ink" : "text-ink-muted")}>
                {p.label}
              </span>
            </button>
          ) : (
            <div key={`empty-${i}`} aria-hidden="true" className="flex h-full min-w-0 flex-1 flex-col pt-5">
              <span className="block w-full flex-1 border-b border-border" />
              <span className="mt-1.5 block text-center text-[11px] tracking-tight text-ink-subtle sm:text-xs sm:tracking-normal">{mode === "month" ? SHORT[i] : ""}</span>
            </div>
          ),
        )}
      </div>

      {/* คำอธิบายสี */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-muted">
        {trend.groups.map((g) => (
          <li key={g.key}>
            <button
              type="button"
              aria-pressed={hi === g.key}
              onMouseEnter={() => setHi(g.key)}
              onMouseLeave={() => setHi(null)}
              onFocus={() => setHi(g.key)}
              onBlur={() => setHi(null)}
              className={cn("flex min-h-8 items-center gap-1.5 rounded-full px-2.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring", hi === g.key && "bg-brand-purple-tint font-semibold text-ink")}
            >
              <span aria-hidden="true" className={cn("size-3 rounded-full", TONE_BG[g.tone])} />
              {g.label}
            </button>
          </li>
        ))}
      </ul>

      {/* สรุปแท่งที่เลือก */}
      <div className="mt-4 min-w-0 rounded-card border border-border bg-surface px-5 py-4" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-ink-muted">รายได้ {title}</p>
          <p className="text-2xl font-semibold text-primary tabular-nums">{cur.text}</p>
        </div>
        <p className="mt-1 text-sm text-ink-muted">
          {cur.delta ? (
            <>
              <span className={cn("font-semibold", cur.deltaTone === "up" ? "text-success" : cur.deltaTone === "down" ? "text-danger" : "text-ink-muted")}>{cur.delta}</span> เทียบ {prevLabel}
              {cur.prev !== null && <> ({num(cur.prev)} {unit})</>}
            </>
          ) : (
            "ยังไม่มีข้อมูลช่วงเดียวกันของปีก่อนให้เทียบ"
          )}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {trend.groups.map((g, gi) => (
            <div key={g.key} onMouseEnter={() => setHi(g.key)} onMouseLeave={() => setHi(null)} className={cn("min-w-0 rounded-control border border-border px-3 py-2 transition-[border-color,box-shadow] duration-150 hover:border-brand-purple/30 hover:shadow-card-hover", hi === g.key && "border-brand-purple/40")}>
              <dt className="mb-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", TONE_BG[g.tone])} />
                {g.label}
              </dt>
              <dd className="text-sm font-semibold break-words tabular-nums">{cur.partTexts[gi]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
