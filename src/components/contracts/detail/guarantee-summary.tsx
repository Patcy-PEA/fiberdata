"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatBaht } from "@/lib/billing";
import { guaranteeState, type GuaranteeState } from "@/lib/contracts/guarantee";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { GuaranteeRow } from "@/lib/contracts/load-detail";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { GuaranteeFileLinks } from "./guarantee-card";

const STATE: Record<GuaranteeState, { label: (left: number) => string; cls: string }> = {
  EXPIRED: { label: () => "หมดอายุแล้ว", cls: "bg-danger/10 text-danger" },
  EXPIRING: { label: (n) => `เหลือ ${n} วัน`, cls: "bg-brand-gold/20 text-primary" },
  OK: { label: () => "ยังมีผล", cls: "bg-success/10 text-success" },
};

/**
 * ข้อความหลักประกันที่หัวสัญญา — กดเพื่อดูรายละเอียดการวางหลักประกัน (หลายรายการ ประเภท วันมีผล สถานะ)
 * สัญญาเก่าที่ยังไม่มีรายการ: แจ้งว่ามีเฉพาะยอดรวม + ลิงก์ไปบันทึกรายละเอียด (กบท.)
 */
export function GuaranteeSummary({
  label,
  items,
  total,
  today,
  revisionLabel,
  editHref,
}: {
  label: string;
  items: GuaranteeRow[];
  total: string | null;
  today: string;
  revisionLabel: string;
  editHref?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "mt-1 flex w-fit max-w-full min-h-8 items-center gap-1 rounded-control text-left text-sm break-words text-ink-muted tabular-nums underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none",
          "hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
        )}
        aria-label={`${label} — ดูรายละเอียดการวางหลักประกัน`}
      >
        {label}
        <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[min(440px,calc(100vw-24px))] gap-0 rounded-xl p-0 shadow-menu ring-border">
        <div className="flex items-baseline justify-between gap-3 border-b border-divider px-4 py-3">
          <div>
            <p className="font-semibold">รายละเอียดหลักประกัน</p>
            <p className="text-xs text-ink-muted">{revisionLabel}</p>
          </div>
          {total && (
            <p className="text-sm text-ink-muted">
              รวม <span className="text-base font-semibold text-primary tabular-nums">{formatBaht(total)}</span> บาท
            </p>
          )}
        </div>
        {items.length ? (
          <ul className="max-h-80 divide-y divide-divider overflow-y-auto">
            {items.map((g) => {
              const { state, left } = guaranteeState(today, g.validTo);
              const st = STATE[state];
              return (
                <li key={g.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="min-w-0 flex-1 font-medium">{GUARANTEE_TYPE_LABEL[g.type]}</p>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", st.cls)}>{g.validTo ? st.label(left) : "ไม่มีวันหมดอายุ"}</span>
                    <p className="font-semibold tabular-nums">{formatBaht(g.amount)} บาท</p>
                  </div>
                  <p className="mt-0.5 text-sm text-ink-muted tabular-nums">
                    มีผล {formatDmyBE(g.validFrom)} – {g.validTo ? formatDmyBE(g.validTo) : "ไม่มีวันหมดอายุ"}
                  </p>
                  {g.note && <p className="mt-0.5 text-sm break-words text-ink-muted">{g.note}</p>}
                  {g.files.length > 0 && (
                    <div className="mt-1.5 text-sm">
                      <GuaranteeFileLinks files={g.files} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-4 py-4 text-sm">
            <p className="text-ink-muted">ฉบับนี้ยังไม่ได้บันทึกรายละเอียดการวางหลักประกัน (ประเภท / วันมีผล) — มีเฉพาะยอดรวมเดิม</p>
            {editHref && (
              <Link
                href={editHref}
                className="mt-3 inline-flex min-h-10 items-center rounded-control border border-input bg-surface px-4 font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
              >
                บันทึกรายละเอียดหลักประกัน
              </Link>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
