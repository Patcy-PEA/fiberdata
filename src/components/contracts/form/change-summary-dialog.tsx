"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, FilePen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { EditItem } from "@/lib/contracts/edit-diff";
import { cn } from "@/lib/utils";

const KIND = {
  changed: { label: "แก้ไข", chip: "bg-brand-gold/20 text-primary" },
  added: { label: "เพิ่ม", chip: "bg-success/10 text-success" },
  removed: { label: "ลบ", chip: "bg-danger/10 text-danger" },
} as const;

export type SummaryFact = { label: string; value: string };

/**
 * สรุปก่อนบันทึกสัญญา (สร้างใหม่ / เพิ่มเอกสารการเปลี่ยนแปลง / แก้ไขข้อมูลฉบับเดิม) — กด "ยืนยัน" จึงบันทึกจริง
 * facts = ข้อมูลหลักที่แสดงด้านบน; items = รายการที่เพิ่ม/แก้/ลบ (เทียบกับค่าเริ่มต้นของฟอร์ม)
 */
export function ChangeSummaryDialog({
  open,
  tone = "purple",
  title,
  subtitle,
  facts,
  items,
  itemsHeading,
  emptyNote,
  onClose,
  onConfirm,
}: {
  open: boolean;
  /** สีหัว modal ตามชนิดการบันทึก — pink = สร้างสัญญาใหม่ */
  tone?: "purple" | "pink";
  title: string;
  subtitle: string;
  facts: SummaryFact[];
  items: EditItem[];
  /** หัวข้อเหนือรายการ เช่น "รายการที่เปลี่ยน" */
  itemsHeading: string;
  emptyNote: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const groups = [...new Set(items.map((i) => i.group))].map((g) => ({ group: g, rows: items.filter((i) => i.group === g) }));
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(600px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-card bg-popover text-sm shadow-menu ring-1 ring-border transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <div className={cn("flex items-start gap-3 border-b border-divider px-5 py-4", tone === "pink" ? "bg-brand-pink-soft" : "bg-brand-purple-soft")}>
            <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-primary", tone === "pink" ? "bg-brand-pink/15" : "bg-brand-purple/15")}>
              <FilePen className="size-5" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold text-primary">{title}</Dialog.Title>
              <Dialog.Description className="mt-0.5 break-words text-ink-muted">{subtitle}</Dialog.Description>
            </div>
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
            {facts.length > 0 && (
              <dl className="flex flex-col gap-2 rounded-control bg-surface px-3 py-2.5 ring-1 ring-border">
                {facts.map((f) => (
                  <div key={f.label} className="grid grid-cols-[130px_minmax(0,1fr)] items-baseline gap-x-3">
                    <dt className="text-ink-muted">{f.label}</dt>
                    <dd className="break-words whitespace-pre-line text-ink">{f.value.trim() || "—"}</dd>
                  </div>
                ))}
              </dl>
            )}

            {groups.length > 0 && <h3 className="-mb-2 text-xs font-medium text-ink-muted">{itemsHeading}</h3>}
            {groups.map(({ group, rows }) => (
              <section key={group} className="flex flex-col gap-2">
                <h4 className="text-sm font-semibold text-primary">{group}</h4>
                <ul className="flex flex-col gap-2">
                  {rows.map((r, i) => (
                    <li key={i} className="rounded-control border border-border bg-surface px-3 py-2.5">
                      <p className="flex items-start gap-2">
                        <span className={cn("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", KIND[r.kind].chip)}>{KIND[r.kind].label}</span>
                        <span className="min-w-0 font-medium break-words text-ink">{r.title}</span>
                      </p>
                      {r.fields.length > 0 && (
                        <dl className="mt-2 flex flex-col gap-1.5 border-t border-divider pt-2">
                          {r.fields.map((f) => (
                            <div key={f.label} className="grid grid-cols-[110px_minmax(0,1fr)] items-baseline gap-x-3 text-sm">
                              <dt className="text-ink-muted">{f.label}</dt>
                              <dd className="flex flex-wrap items-baseline gap-x-2 break-words text-ink">
                                {r.kind === "changed" ? (
                                  <>
                                    <span className="text-ink-muted line-through decoration-ink-subtle/60">{f.from}</span>
                                    <ArrowRight aria-label="เป็น" className="size-3.5 self-center text-ink-subtle" />
                                    <span className="font-semibold text-primary">{f.to}</span>
                                  </>
                                ) : (
                                  <span className={cn(r.kind === "removed" && "text-ink-muted line-through decoration-ink-subtle/60")}>{r.kind === "removed" ? f.from : f.to}</span>
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {!items.length && emptyNote && <p className="text-ink-muted">{emptyNote}</p>}
          </div>

          <div className="flex justify-end gap-2 border-t border-divider px-5 py-4">
            <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "lg" })}>
              กลับไปแก้ไข
            </button>
            <button type="button" onClick={onConfirm} className={buttonVariants({ size: "lg" })}>
              ยืนยัน
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
