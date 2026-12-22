"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtSheetMonth, MONTH_TH } from "@/lib/quotations/billing-sheet";
import { cn } from "@/lib/utils";

const arrow =
  "inline-flex size-9 items-center justify-center rounded-lg text-ink-muted outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30";

/** เลือกเดือน/ปี (แสดงเป็น พ.ศ.) — value เป็น "YYYY-MM" หรือ "" */
export function MonthPicker({
  value,
  onChange,
  placeholder = "เลือกเดือน/ปี",
  labelledBy,
  disabled,
  clearable,
  defaultYear,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  labelledBy: string;
  disabled?: boolean;
  clearable?: boolean;
  defaultYear?: number;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.slice(0, 4)) || defaultYear || new Date().getFullYear());
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setYear(Number(value.slice(0, 4)) || defaultYear || new Date().getFullYear());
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
        <span className={cn("flex-1 tabular-nums", !value && "text-ink-muted")}>{value ? fmtSheetMonth(value) : placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[288px] gap-3 rounded-xl bg-card p-3 shadow-menu ring-border">
        <div className="flex items-center justify-between">
          <button type="button" className={arrow} onClick={() => setYear((y) => y - 1)} aria-label="ปีก่อนหน้า">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="text-base font-semibold tabular-nums" aria-live="polite">
            {year + 543}
          </span>
          <button type="button" className={arrow} onClick={() => setYear((y) => y + 1)} aria-label="ปีถัดไป">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {MONTH_TH.map((name, i) => {
            const v = `${year}-${String(i + 1).padStart(2, "0")}`;
            const selected = v === value;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={selected}
                onClick={() => pick(v)}
                className={cn(
                  "h-10 rounded-lg text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/30",
                  selected ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
        {clearable && value && (
          <button type="button" onClick={() => pick("")} className="self-start rounded-md px-1 text-sm text-ink-muted underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30">
            ล้างค่า (ใช้เดือนก่อนเดือนเริ่มเรียกเก็บ)
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
