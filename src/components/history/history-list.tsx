"use client";

import { ArrowRight } from "lucide-react";
import { useId } from "react";
import { TONE_BG } from "@/components/dashboard/tone";
import type { HistoryItem } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

/** ค่าเดิม (แดง) ↔ ค่าใหม่ (เขียว) เคียงข้างกัน */
export function Diff({ before, after, large, className }: { before: string; after: string; large?: boolean; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2", className)}>
      <div className="rounded-control bg-danger/10 px-3 py-2">
        <p className="mb-0.5 text-xs text-danger">ค่าเดิม</p>
        <p className={cn("font-medium break-words text-danger", large ? "text-base" : "text-sm")}>{before}</p>
      </div>
      <ArrowRight className="size-4 self-center text-ink-muted" aria-label="เปลี่ยนเป็น" />
      <div className="rounded-control bg-success/10 px-3 py-2">
        <p className="mb-0.5 text-xs text-success">ค่าใหม่</p>
        <p className={cn("font-semibold break-words text-success", large ? "text-base" : "text-sm")}>{after}</p>
      </div>
    </div>
  );
}

const ACTION_CHIP: Record<HistoryItem["action"], string> = {
  เพิ่ม: "bg-success/15 text-success",
  ลบ: "bg-danger/15 text-danger",
  กู้คืน: "bg-brand-purple-tint text-primary",
  แก้ไข: "bg-brand-gold/25 text-primary",
};

const initials = (actor: string) =>
  actor
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase() || "?";

/**
 * ประวัติการแก้ไข: ซ้าย = ใคร (บัญชี + หน่วยงาน) · ขวา = บรรทัดเดียวตอบ ทำอะไร (ประเภท) กับอะไร ที่หน้าไหน เมื่อไหร่
 * แล้วตามด้วยค่าเดิม→ค่าใหม่ (ถ้ามี) · แสดงอย่างเดียว ไม่มีการกดแถว
 */
export function HistoryList({ items }: { items: HistoryItem[] }) {
  return (
    <ul>
      {items.map((h) => {
        const body = (
          <>
            <span className="flex w-[68px] shrink-0 flex-col items-center gap-1 text-center">
              <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {initials(h.actor)}
              </span>
              <span className="w-full text-xs leading-tight font-medium break-all">{h.actor}</span>
              <span className="text-xs text-ink-muted">{h.unit}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm leading-relaxed">
                <span className={cn("mr-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-semibold", ACTION_CHIP[h.action])}>{h.action}</span>
                <span className="font-medium break-words">{h.what}</span>
                {/* · ติดกับข้อความถัดไป (nowrap) ไม่ให้ค้างท้ายบรรทัด */}
                <span className="whitespace-nowrap text-ink-muted">
                  {" "}
                  ·{" "}
                  <span aria-hidden="true" className={cn("mr-1 inline-block size-2 rounded-full align-middle", TONE_BG[h.tone])} />
                  {h.page}
                </span>
                <span className="whitespace-nowrap text-ink-muted"> · {h.relative}</span>
              </span>
              {h.facts && h.facts.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-sm">
                  {h.facts.map((f) => (
                    <li key={f.label} className="break-words">
                      <span className="text-ink-muted">{f.label}: </span>
                      {f.value}
                    </li>
                  ))}
                </ul>
              )}
              {h.diffs && h.diffs.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-sm">
                  {h.diffs.map((d) => (
                    <li key={d.label} className="break-words">
                      <span className="text-ink-muted">{d.label}: </span>
                      <span className="text-danger">{d.before}</span>
                      <ArrowRight className="mx-1 inline size-3.5 align-text-bottom text-ink-muted" aria-label="เปลี่ยนเป็น" />
                      <span className="font-semibold text-success">{d.after}</span>
                    </li>
                  ))}
                </ul>
              )}
              {h.diff && <Diff className="mt-2" before={h.diff.before} after={h.diff.after} />}
              <span className="mt-1 block text-xs text-ink-muted">{h.when}</span>
            </span>
          </>
        );
        return (
          <li key={h.id} className="flex items-start gap-3 border-b border-divider py-3.5 last:border-b-0">
            {body}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * การ์ดประวัติสำเร็จรูปสำหรับหน้ารายละเอียด (เส้นทาง Fiber, วงจร Bandwidth ฯลฯ):
 * แสดง `preview` รายการแรก ที่เหลือกด "ดูทั้งหมด" เพื่อกางออก
 *   const entries = await loadHistory({ ...where ของหน้านี้ }, 50);
 *   <HistoryCard items={entries.map((e) => e.item)} />
 */
export function HistoryCard({ items, title = "ประวัติการเปลี่ยนแปลง", preview = 5 }: { items: HistoryItem[]; title?: string; preview?: number }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="rounded-card border border-border bg-card px-5 py-5 shadow-card sm:px-6">
      <h2 id={titleId} className="mb-1 text-lg font-semibold">
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">ยังไม่มีประวัติการเปลี่ยนแปลง</p>
      ) : (
        <>
          <HistoryList items={items.slice(0, preview)} />
          {items.length > preview && (
            <details className="group">
              <summary className="cursor-pointer rounded-md py-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring group-open:hidden">
                ดูทั้งหมด ({items.length} รายการ)
              </summary>
              <HistoryList items={items.slice(preview)} />
            </details>
          )}
        </>
      )}
    </section>
  );
}
