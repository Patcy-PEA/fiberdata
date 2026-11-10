"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** ค่าของฟอร์มเป็นข้อความเดียว ใช้เทียบว่ามีการแก้ไขหรือไม่ */
export function serializeForm(form: HTMLFormElement): string {
  return JSON.stringify([...new FormData(form).entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string"));
}

/**
 * ปุ่ม "ยกเลิก" ของฟอร์ม — ยังไม่ได้แก้อะไร: ออกทันที; แก้แล้ว: ถามยืนยันก่อน (สไตล์เดียวกับยืนยันลบ)
 * isDirty() ให้ฟอร์มเป็นคนบอก เพราะต้องเทียบกับค่าตอนเปิดฟอร์ม
 */
export function CancelButton({ href, isDirty }: { href: string; isDirty: () => boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o && !isDirty()) {
          router.push(href);
          return;
        }
        setOpen(o);
      }}
    >
      <PopoverTrigger className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</PopoverTrigger>
      <PopoverContent align="end" className="w-[min(320px,calc(100vw-32px))] gap-3 rounded-xl p-4 shadow-menu ring-border">
        <PopoverTitle className="text-[15px] font-semibold">ทิ้งข้อมูลที่แก้ไข?</PopoverTitle>
        <PopoverDescription className="text-sm leading-relaxed text-ink-muted">ข้อมูลที่กรอกหรือแก้ไขในฟอร์มนี้ยังไม่ได้บันทึก ถ้าออกตอนนี้ข้อมูลจะหายไป</PopoverDescription>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonVariants({ variant: "outline" })}>
            แก้ไขต่อ
          </button>
          <button type="button" onClick={() => router.push(href)} className={cn(buttonVariants(), "bg-danger text-white hover:bg-danger/85")}>
            ทิ้งการแก้ไข
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
