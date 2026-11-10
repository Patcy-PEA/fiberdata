"use client";

import { ArrowRight, History as HistoryIcon, X } from "lucide-react";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { HistoryRow } from "@/lib/contracts/load-detail";
import { auditValue, ENTITY_LABEL, FIELD_LABEL } from "@/lib/dashboard/format";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, pill } from "./bits";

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

/** ลิงก์เล็กท้ายหน้า "ประวัติการแก้ไขข้อมูล (n)" → แผงด้านขวา 440px */
export function AuditPanel({ rows }: { rows: HistoryRow[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-control px-1.5 text-sm text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HistoryIcon className="size-4" aria-hidden="true" /> ประวัติการแก้ไขข้อมูล ({rows.length})
      </button>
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
