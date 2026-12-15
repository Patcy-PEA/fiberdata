"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { daysInMonth } from "@/lib/billing";
import { fmtSheetDate, MONTH_TH } from "@/lib/quotations/billing-sheet";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const arrow =
  "inline-flex size-9 items-center justify-center rounded-lg text-ink-muted outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30";

/** เลือกวันที่ (แสดงเป็น พ.ศ.) — value เป็น "YYYY-MM-DD" หรือ "" */
export function DatePicker({
  value,
  onChange,
  placeholder = "เลือกวันที่",
  labelledBy,
  disabled,
  min,
  max,
  startMonth,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  labelledBy: string;
  disabled?: boolean;
  /** วันที่เลือกได้เร็วสุด/ช้าสุด (YYYY-MM-DD) */
  min?: string;
  max?: string;
  /** เดือนที่เปิดขึ้นมาตอนยังไม่เลือก (YYYY-MM) */
  startMonth?: string;
}) {
  const [open, setOpen] = useState(false);
  const initial = () => (value || startMonth || new Date().toISOString()).slice(0, 7);
  const [ym, setYm] = useState(initial);
  const [y, m] = ym.split("-").map(Number);
  const shift = (d: number) => {
    const i = y * 12 + (m - 1) + d;
    setYm(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  };
  const offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setYm(initial());
        setOpen(o);
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        aria-labelledby={labelledBy}
        className={cn(
          "flex h-11 w-full items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-base outline-none transition-colors",
          "hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 aria-expanded:border-primary",
          "disabled:cursor-not-allowed disabled:bg-surface disabled:text-ink-muted",
        )}
      >
        <CalendarDays className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <span className={cn("flex-1 whitespace-nowrap tabular-nums", !value && "text-ink-muted")}>{value ? fmtSheetDate(value) : placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[300px] gap-2 rounded-xl bg-card p-3 shadow-menu ring-border">
        <div className="flex items-center justify-between">
          <button type="button" className={arrow} onClick={() => shift(-1)} aria-label="เดือนก่อนหน้า">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="text-base font-semibold tabular-nums" aria-live="polite">
            {MONTH_TH[m - 1]} {y + 543}
          </span>
          <button type="button" className={arrow} onClick={() => shift(1)} aria-label="เดือนถัดไป">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs text-ink-muted">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {Array.from({ length: offset }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: daysInMonth(ym) }, (_, i) => {
            const iso = `${ym}-${String(i + 1).padStart(2, "0")}`;
            const out = (!!min && iso < min) || (!!max && iso > max);
            const selected = iso === value;
            return (
              <button
                key={iso}
                type="button"
                disabled={out}
                aria-pressed={selected}
                onClick={() => {
                  onChange(iso);
                  setOpen(false);
                }}
                className={cn(
                  "mx-auto size-9 rounded-lg text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/30",
                  selected ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted",
                  out && "cursor-not-allowed text-ink-muted/40 hover:bg-transparent",
                )}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
