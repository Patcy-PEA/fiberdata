"use client";

import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { ICONS, TONE_CHIP } from "@/components/dashboard/tone";
import { NavIcon } from "@/components/shell/nav-icon";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { HistoryRow } from "@/lib/contracts/load-detail";
import { auditValue, ENTITY_LABEL, FIELD_LABEL, ROLE_UNIT } from "@/lib/dashboard/format";
import type { IconKey, Tone } from "@/lib/dashboard/types";
import { formatDateTimeBE, formatRelativeTh } from "@/lib/format";
import { cn } from "@/lib/utils";
import { card, EmptyState, pill } from "./bits";

/** รายการ audit log ของสัญญา การแก้ไข ระยะ และรายการบริการ */
export function History({ rows }: { rows: HistoryRow[] }) {
  if (rows.length === 0) return <EmptyState>ยังไม่มีประวัติการแก้ไขในระบบ</EmptyState>;
  return (
    <ul className="divide-y divide-divider">
      {rows.map((h) => {
        const created = !h.field && h.oldValue == null;
        const deleted = !h.field && h.newValue == null && h.oldValue != null;
        const entity = ENTITY_LABEL[h.entity] ?? h.entity;
        // เอกสาร: บอกชื่อไฟล์ เพราะเอกสารที่ลบแล้วไม่มีให้เปิดดูในหน้าอีก
        const row = (created ? h.newValue : h.oldValue) as { fileName?: unknown } | null;
        const fileName = h.entity === "Document" && typeof row?.fileName === "string" ? row.fileName : null;
        const action = fileName
          ? `${created ? "อัปโหลด" : "ลบ"} ${fileName}`
          : created
            ? "สร้างข้อมูล"
            : deleted
              ? "ลบข้อมูล"
              : h.field
                ? (FIELD_LABEL[h.field] ?? h.field)
                : "แก้ไขข้อมูล";
        return (
          <li key={h.id} className="px-5 py-3.5">
            <p className="text-sm">
              <span className={cn(pill, "mr-2 bg-brand-purple-tint text-primary")}>{entity}</span>
              <span className="font-medium break-all">{action}</span>
            </p>
            {!created && h.field && (
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm break-all">
                <span className="text-ink-muted line-through">{auditValue(h.oldValue)}</span>
                <ArrowRight className="size-3.5 shrink-0 text-ink-subtle" aria-label="เป็น" />
                <span>{auditValue(h.newValue)}</span>
              </p>
            )}
            {h.reason && <p className="mt-1 text-sm text-ink-muted">เหตุผล: {h.reason}</p>}
            <p className="mt-1 text-xs text-ink-subtle">
              {h.actor} · {formatDateTimeBE(h.at)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** หัวข้อแถวแบบเดียวกับ "ประวัติล่าสุด" ในหน้า Dashboard: เพิ่ม/ลบ/แก้ไข + ชนิดข้อมูล (+ ฟิลด์) */
function summary(h: HistoryRow): { title: string; icon: IconKey; tone: Tone } {
  const action = h.oldValue == null ? "เพิ่ม" : h.newValue == null ? "ลบ" : "แก้ไข";
  const entity = ENTITY_LABEL[h.entity] ?? h.entity;
  const row = (h.oldValue == null ? h.newValue : h.oldValue) as { fileName?: unknown } | null;
  const fileName = h.entity === "Document" && typeof row?.fileName === "string" ? row.fileName : null;
  const title = fileName
    ? `${action === "เพิ่ม" ? "อัปโหลด" : action} ${fileName}`
    : `${action}${entity}${h.field ? ` · ${FIELD_LABEL[h.field] ?? h.field}` : ""}`;
  const icon: IconKey = h.entity === "Document" && action === "เพิ่ม" ? "upload" : action === "เพิ่ม" ? "plus" : action === "ลบ" ? "trash" : "edit";
  return { title, icon, tone: h.entity === "Document" ? "gold" : "navy" };
}

const RECENT = 4;

/** การ์ด "ประวัติล่าสุด" (รูปแบบเดียวกับหน้า Dashboard) → "ดูทั้งหมด" เปิดแผงด้านขวา 440px */
export function AuditPanel({ rows }: { rows: HistoryRow[] }) {
  const [open, setOpen] = useState(false);
  const now = new Date();
  return (
    <>
      <section className={cn(card, "min-w-0 px-6 py-[22px]")} aria-labelledby="contract-hist-title">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <h2 id="contract-hist-title" className="text-lg font-semibold">
            ประวัติล่าสุด
          </h2>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className="rounded-md px-1 py-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              ดูทั้งหมด ({rows.length})
            </button>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-muted">ยังไม่มีประวัติการแก้ไข</p>
        ) : (
          <ul>
            {rows.slice(0, RECENT).map((h) => {
              const s = summary(h);
              return (
                <li key={h.id} className="border-b border-divider last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-haspopup="dialog"
                    className="-mx-2 flex w-[calc(100%+16px)] gap-3 px-2 py-3.5 text-left outline-none transition-colors hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", TONE_CHIP[s.tone])}>
                      <NavIcon d={ICONS[s.icon]} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-medium break-all">{s.title}</span>
                      <span className="mt-0.5 block text-sm text-ink-muted" suppressHydrationWarning>
                        {ROLE_UNIT[h.role] ?? h.role} · {formatRelativeTh(h.at, now)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full gap-0 border-l-0 p-0 shadow-[-12px_0_40px_rgba(20,16,40,0.16)] data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]"
        >
          <div className="flex items-start gap-3 border-b border-divider px-5 py-4">
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-lg font-semibold text-primary">ประวัติการแก้ไขข้อมูล</SheetTitle>
              <SheetDescription className="text-sm text-ink-muted">จาก audit log (append-only) · 50 รายการล่าสุด</SheetDescription>
            </div>
            <SheetClose className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="ปิด">
              <X aria-hidden="true" />
            </SheetClose>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <History rows={rows} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
