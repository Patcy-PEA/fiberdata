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

/**
 * ประวัติการแก้ไข: แถวคั่นเส้นบาง ไม่มีกรอบซ้อนในการ์ด
 * บรรทัดบน = ป้ายทำอะไร + หัวเรื่อง · ขวาสุด = หน้าที่แก้ (จุดสี)
 * ถัดลงมา = บริษัท/สัญญา/ช่องอื่นในบรรทัดเดียว · การเปลี่ยนค่า (ถ้ามี) · ท้ายแถว = โดยใคร · เมื่อไหร่ · แสดงอย่างเดียว ไม่มีการกดแถว
 */
export function HistoryList({ items }: { items: HistoryItem[] }) {
  return (
    <ul className="divide-y divide-divider">
      {items.map((h) => (
        <li key={h.id} className="py-3">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 text-sm leading-snug font-semibold break-words">
              <span className={cn("mr-2 inline-block rounded-full px-2 py-0.5 align-middle text-xs font-semibold", ACTION_CHIP[h.action])}>{h.action}</span>
              {h.what}
            </p>
            <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-ink-muted">
              <span aria-hidden="true" className={cn("size-2 rounded-full", TONE_BG[h.tone])} />
              {h.page}
            </span>
          </div>
          {/* บริษัท = ชื่อบริษัทเอง · สัญญา = "สัญญา บ.x/yyyy" · ช่องอื่น = "ช่อง: ค่า" */}
          {h.facts && h.facts.length > 0 && (
            <p className="mt-1 text-sm break-words">{h.facts.map((f) => (f.label === "บริษัท" ? f.value : f.label === "สัญญา" ? `สัญญา ${f.value}` : `${f.label}: ${f.value}`)).join(" · ")}</p>
          )}
          {h.diffs?.map((d, i) => (
            // ป้ายซ้ำได้ (เช่นหลายช่องที่ไม่มีป้ายไทย = "ข้อมูลอื่น") จึงใช้ลำดับร่วมด้วย
            <p key={`${i}-${d.label}`} className="mt-1 text-sm break-words">
              <span className="text-ink-muted">{d.label}: </span>
              <span className="text-danger">{d.before}</span>
              <ArrowRight className="mx-1 inline size-3.5 align-text-bottom text-ink-muted" aria-label="เปลี่ยนเป็น" />
              <span className="font-semibold text-success">{d.after}</span>
            </p>
          ))}
          {h.diff && <Diff className="mt-2" before={h.diff.before} after={h.diff.after} />}
          <p className="mt-1 text-xs text-ink-muted">
            {h.actor} ({h.unit}) · {h.when} ({h.relative})
          </p>
        </li>
      ))}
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
