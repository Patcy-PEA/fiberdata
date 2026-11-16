"use client";

import { ArrowRight, ChevronDown, X } from "lucide-react";
import { useId, useState } from "react";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { DetailPanel as Panel, DetailRow } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { regionBg, TONE_BG } from "./tone";

function RowBody({ r }: { r: DetailRow }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2 text-sm font-medium">
          {r.regionIndex && <span aria-hidden="true" className={cn("size-2.5 shrink-0 translate-y-px rounded-full", regionBg(r.regionIndex))} />}
          {r.label}
        </span>
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums">{r.value}</span>
      </div>
      {r.label2 && <p className="mt-0.5 text-sm break-words">{r.label2}</p>}
      {r.sub && <p className="mt-0.5 text-sm break-words text-ink-muted">{r.sub}</p>}
      {r.barPct !== undefined && (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-divider">
          <span
            className={cn("block h-full rounded-full", r.regionIndex ? regionBg(r.regionIndex) : TONE_BG[r.tone ?? "navy"])}
            style={{ width: `${r.barPct}%` }}
          />
        </span>
      )}
    </>
  );
}

/** แถวที่มี children กดเปิดดูรายการย่อยได้ (เช่น เขต → รายชื่อสัญญา/บริษัท) */
function ExpandableRow({ r }: { r: DetailRow }) {
  const [open, setOpen] = useState(r.active ?? false);
  const id = useId();
  const has = (r.children?.length ?? 0) > 0;
  return (
    <li className={cn("border-b border-divider", r.active && "-mx-2 rounded-lg bg-brand-purple-soft px-2")}>
      <button
        type="button"
        disabled={!has}
        aria-expanded={has ? open : undefined}
        aria-controls={has ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-2 rounded-md py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      >
        <span className="min-w-0 flex-1">
          <RowBody r={r} />
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("mt-0.5 size-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180", !has && "invisible")}
        />
      </button>
      {has && open && (
        <ul id={id} aria-label={r.childrenLabel} className="mb-3 ml-1 border-l-2 border-brand-purple-tint pl-3">
          {r.children!.map((c, i) => (
            <li key={i} className="border-b border-divider py-2.5 last:border-b-0">
              <RowBody r={c} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function RowList({ rows }: { rows: DetailRow[] }) {
  return (
    <ul>
      {rows.map((r, i) =>
        r.children ? (
          <ExpandableRow key={`${i}-${r.label}`} r={r} />
        ) : (
          <li key={i} className={cn("border-b border-divider py-3", r.active && "-mx-2 rounded-lg bg-brand-purple-soft px-2")}>
            <RowBody r={r} />
          </li>
        ),
      )}
    </ul>
  );
}

/** แผงรายละเอียดเลื่อนจากขวา 440px (DESIGN.md: Dashboard ข้อ 3) */
export function DetailPanel({
  panel,
  onClose,
  onNavigate,
}: {
  panel: Panel | null;
  onClose: () => void;
  /** เปลี่ยนไป panel อื่นโดยไม่ปิดแผง (เช่น กดแท่งเดือนในกราฟ) */
  onNavigate?: (key: string) => void;
}) {
  return (
    <Sheet open={!!panel} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full gap-0 border-l-0 p-0 shadow-[-12px_0_40px_rgba(20,16,40,0.16)] sm:max-w-[440px] data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]"
      >
        {panel && (
          <>
            <div className="flex items-start gap-3 border-b border-divider px-6 pt-6 pb-[18px]">
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-sm font-medium text-brand-purple">{panel.eyebrow}</p>
                <SheetTitle className="text-2xl leading-tight font-semibold">{panel.title}</SheetTitle>
                <SheetDescription className="mt-1.5 text-sm text-ink-muted">{panel.subtitle}</SheetDescription>
              </div>
              <SheetClose
                aria-label="ปิด"
                className="flex size-11 shrink-0 items-center justify-center rounded-control border border-input bg-surface outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-[18px]" aria-hidden="true" />
              </SheetClose>
            </div>

            <div className="flex flex-1 flex-col gap-[22px] overflow-y-auto px-6 pt-5 pb-7">
              {panel.lead && (
                <p className="rounded-xl bg-brand-purple-soft px-[18px] py-4 text-base leading-relaxed break-words">{panel.lead}</p>
              )}

              {panel.big && (
                <div className="rounded-xl bg-brand-purple-soft px-[18px] py-4">
                  <p className="mb-0.5 text-sm text-ink-muted">{panel.big.label}</p>
                  <p className="text-[32px] font-semibold text-primary tabular-nums">
                    {(() => {
                      // "24,142,179.01 บาท" → ตัวเลขใหญ่ + หน่วยเล็ก
                      const m = /^(.*?)\s+((?:ล้าน)?บาท)$/.exec(panel.big.value);
                      return m ? (
                        <>
                          {m[1]} <span className="text-base font-medium text-ink-muted">{m[2]}</span>
                        </>
                      ) : (
                        panel.big.value
                      );
                    })()}
                  </p>
                </div>
              )}

              {panel.chart && (
                <div>
                  <h3 className={cn("text-sm font-semibold", panel.chart.bars.some((b) => b.panelKey) ? "mb-0.5" : "mb-3")}>{panel.chart.title}</h3>
                  {panel.chart.bars.some((b) => b.panelKey) && onNavigate && (
                    <p className="mb-3 text-xs text-ink-muted">กดแท่งเพื่อดูรายละเอียด</p>
                  )}
                  <div
                    role={panel.chart.bars.some((b) => b.panelKey) ? "group" : "img"}
                    aria-label={panel.chart.aria}
                    className="flex h-[150px] items-end gap-2 border-b border-border pb-1"
                  >
                    {panel.chart.bars.map((b) => {
                      const inner = (
                        <>
                          <span className={cn("text-xs", b.active ? "font-semibold text-ink" : "text-ink-muted")}>{b.display}</span>
                          <span
                            className={cn(
                              "block w-full max-w-[34px] rounded-t-md rounded-b-[2px] transition-colors",
                              b.active ? TONE_BG[panel.chart!.tone] : "bg-brand-purple-tint",
                              b.panelKey && !b.active && "group-hover:bg-brand-purple/30",
                            )}
                            style={{ height: `${b.pct}%` }}
                          />
                        </>
                      );
                      const cls = "flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5";
                      return b.panelKey && onNavigate ? (
                        <button
                          key={b.label}
                          type="button"
                          aria-label={`ดูรายละเอียด ${b.label.replace("\n", " ")} (${b.display})`}
                          aria-current={b.active ? "true" : undefined}
                          onClick={() => onNavigate(b.panelKey!)}
                          className={cn(cls, "group cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring")}
                        >
                          {inner}
                        </button>
                      ) : (
                        <div key={b.label} className={cls}>
                          {inner}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex gap-2" aria-hidden="true">
                    {panel.chart.bars.map((b) => (
                      <span key={b.label} className={cn("min-w-0 flex-1 text-center text-xs whitespace-pre-line", b.active ? "font-semibold text-ink" : "text-ink-muted")}>
                        {b.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {panel.diff && (
                <div>
                  <h3 className="mb-2.5 text-sm font-semibold">การเปลี่ยนแปลง</h3>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
                    <div className="rounded-control bg-divider px-3.5 py-3">
                      <p className="mb-0.5 text-xs text-ink-muted">ค่าเดิม</p>
                      <p className="text-base font-medium break-words text-ink-muted line-through">{panel.diff.before}</p>
                    </div>
                    <ArrowRight className="size-[18px] text-brand-purple" aria-label="เปลี่ยนเป็น" />
                    <div className="rounded-control bg-brand-purple-tint px-3.5 py-3">
                      <p className="mb-0.5 text-xs text-ink-muted">ค่าใหม่</p>
                      <p className="text-base font-semibold break-words text-primary">{panel.diff.after}</p>
                    </div>
                  </div>
                </div>
              )}

              {panel.rowsTitle && (
                <div>
                  <h3 className="mb-1.5 text-sm font-semibold">{panel.rowsTitle}</h3>
                  {panel.rows && panel.rows.length > 0 ? (
                    <RowList rows={panel.rows} />
                  ) : (
                    <p className="py-3 text-sm text-ink-muted">{panel.emptyRowsText ?? "ไม่มีข้อมูล"}</p>
                  )}
                </div>
              )}

              {panel.sections?.map((s) => (
                <div key={s.title}>
                  <h3 className="mb-1.5 text-sm font-semibold">{s.title}</h3>
                  <RowList rows={s.rows} />
                </div>
              ))}

              {panel.kv && panel.kv.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {panel.kv.map((kv) => (
                    <div key={kv.k} className="min-w-0 rounded-control border border-border px-3.5 py-3">
                      <p className="mb-0.5 text-xs text-ink-muted">{kv.k}</p>
                      <p className="text-base font-semibold break-words">{kv.v}</p>
                    </div>
                  ))}
                </div>
              )}

              {panel.note && <p className="text-xs text-ink-muted">{panel.note}</p>}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
