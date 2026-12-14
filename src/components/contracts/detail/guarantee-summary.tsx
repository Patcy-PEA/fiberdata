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

export type GuaranteeHistoryEntry = { revisionNo: number; label: string; total: string | null; items: GuaranteeRow[] };

/**
 * ข้อความหลักประกันที่หัวสัญญา — กดเพื่อดูประวัติการวางหลักประกันตั้งแต่ต้นฉบับ (เรียงจากต้นฉบับไปครั้งล่าสุด)
 * ฉบับที่ยังไม่มีรายการ: แจ้งว่ามีเฉพาะยอดรวม; ฉบับที่แก้ได้มีลิงก์ไปบันทึกรายละเอียด (กบท.)
 */
export function GuaranteeSummary({
  label,
  history,
  selected,
  today,
  editHref,
}: {
  label: string;
  history: GuaranteeHistoryEntry[];
  /** ฉบับที่กำลังดูอยู่ — ไฮไลต์ในประวัติ */
  selected: number;
  today: string;
  /** ลิงก์บันทึกรายละเอียดของฉบับที่ดูอยู่ (เฉพาะฉบับล่าสุด) */
  editHref?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "mt-1 flex w-fit max-w-full min-h-8 items-center gap-1 rounded-control text-left text-sm break-words text-ink-muted tabular-nums underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none",
          "hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
        )}
        aria-label={`${label} — ดูประวัติหลักประกัน`}
      >
        {label}
        <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-[min(440px,calc(100vw-24px))] gap-0 rounded-xl p-0 shadow-menu ring-border">
        <div className="border-b border-divider px-4 py-3">
          <p className="font-semibold">ประวัติหลักประกัน</p>
          <p className="text-xs text-ink-muted">ตั้งแต่ต้นฉบับ · {history.length} ฉบับ</p>
        </div>
        <ol className="max-h-96 divide-y divide-divider overflow-y-auto">
          {history.map((h) => (
            <li key={h.revisionNo} className={cn(h.revisionNo === selected && "bg-brand-purple-soft/40")}>
              <div className="flex items-baseline justify-between gap-3 px-4 pt-3">
                <p className="font-semibold">
                  {h.label}
                  {h.revisionNo === selected && <span className="ml-2 text-xs font-normal text-ink-muted">(ฉบับที่ดูอยู่)</span>}
                </p>
                {h.total && (
                  <p className="text-sm text-ink-muted">
                    รวม <span className="text-base font-semibold text-primary tabular-nums">{formatBaht(h.total)}</span> บาท
                  </p>
                )}
              </div>
              {h.items.length ? (
                <ul className="divide-y divide-divider/60">
                  {h.items.map((g) => {
                    const { state, left } = guaranteeState(today, g.validTo);
                    const st = STATE[state];
                    return (
                      <li key={g.id} className="px-4 py-2.5">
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
                <div className="px-4 pt-1 pb-3 text-sm">
                  <p className="text-ink-muted">ยังไม่ได้บันทึกรายละเอียดการวางหลักประกัน (ประเภท / วันมีผล) — มีเฉพาะยอดรวมเดิม</p>
                  {editHref && h.revisionNo === selected && (
                    <Link
                      href={editHref}
                      className="mt-2 inline-flex min-h-10 items-center rounded-control border border-input bg-surface px-4 font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      บันทึกรายละเอียดหลักประกัน
                    </Link>
                  )}
                </div>
              )}
              {h.items.length > 0 && <div className="pb-1" />}
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
