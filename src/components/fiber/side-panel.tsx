"use client";

import { X } from "lucide-react";
import { startTransition, type FormEvent, type ReactNode } from "react";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** แผงเลื่อนจากขวา 440px (แบบเดียวกับแผงผู้ประสานงานในหน้าคู่สัญญา) — children เป็น body + footer ของแผง */
export function SidePanel({ open, onClose, eyebrow, title, wide = false, children }: { open: boolean; onClose: () => void; eyebrow?: string; title: string; /** หน้าต่างกว้าง (รายการ + รายละเอียด) แทน 440px */ wide?: boolean; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={cn(
          "w-full gap-0 border-l-0 p-0 text-base shadow-[-12px_0_40px_rgba(20,16,40,0.16)] data-[side=right]:w-full",
          wide ? "data-[side=right]:sm:max-w-[min(1120px,94vw)]" : "data-[side=right]:sm:max-w-[440px]",
        )}
      >
        <div className="flex items-start gap-3 border-b border-divider px-6 pt-6 pb-[18px]">
          <div className="min-w-0 flex-1">
            {eyebrow && <p className="mb-1 text-sm font-medium break-words text-primary">{eyebrow}</p>}
            <SheetTitle className="text-2xl leading-tight font-semibold">{title}</SheetTitle>
          </div>
          <SheetClose
            aria-label="ปิด"
            className="flex size-11 shrink-0 items-center justify-center rounded-control border border-input bg-surface outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-[18px]" aria-hidden="true" />
          </SheetClose>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  );
}

// *:shrink-0 — กล่องนี้เลื่อนได้ ช่องข้างในต้องไม่ถูกบีบจนข้อความล้นทับช่องถัดไป
export const panelBody = "flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 *:shrink-0";
export const panelFooter = "flex justify-end gap-2 border-t border-divider px-6 py-4";

/**
 * ส่งฟอร์มเข้า action ของ useActionState โดยไม่รีเซ็ตฟอร์ม (form action ของ React รีเซ็ตทุกครั้ง)
 * — ส่งไม่ผ่านแล้วตัวเลือก/ไฟล์ที่เลือกไว้ยังอยู่ ไม่ต้องเลือกใหม่
 */
export const keepValues = (action: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const fd = new FormData(e.currentTarget);
  startTransition(() => action(fd));
};
