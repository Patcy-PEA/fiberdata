"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** ปุ่มลบพร้อมกล่องยืนยัน — ส่ง server action ผ่าน <form> */
export function ConfirmDelete({
  action,
  title,
  description,
  trigger,
  triggerClassName,
  triggerLabel,
  blocked = false,
}: {
  action: (prev: FormState) => Promise<FormState>;
  title: string;
  description: string;
  trigger: ReactNode;
  triggerClassName?: string;
  /** aria-label ของปุ่ม (ถ้า trigger เป็นไอคอน) */
  triggerLabel?: string;
  /** ลบไม่ได้ — แสดงคำอธิบายอย่างเดียว ไม่มีปุ่มยืนยัน */
  blocked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={triggerLabel} className={triggerClassName}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(320px,calc(100vw-32px))] gap-3 rounded-xl p-4 shadow-menu ring-border">
        <PopoverTitle className="text-[15px] font-semibold">{title}</PopoverTitle>
        <PopoverDescription className="text-sm leading-relaxed text-ink-muted">{description}</PopoverDescription>
        {state.message && (
          <p role="alert" className="rounded-lg bg-danger/5 px-3 py-2 text-[13px] text-danger">
            {state.message}
          </p>
        )}
        <form action={formAction} className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonVariants({ variant: "outline" })}>
            {blocked ? "ปิด" : "ยกเลิก"}
          </button>
          {!blocked && (<button type="submit" disabled={pending} className={cn(buttonVariants(), "bg-danger text-white hover:bg-danger/85")}>
            {pending ? "กำลังลบ…" : "ยืนยันลบ"}
          </button>)}
        </form>
      </PopoverContent>
    </Popover>
  );
}
