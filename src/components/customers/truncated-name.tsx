"use client";

import { useEffect, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * ชื่อที่ตัดด้วย … — แสดงชื่อเต็มใน tooltip เมื่อ hover หรือ focus แถว (ลิงก์ที่ครอบอยู่)
 * แสดงเฉพาะเมื่อถูกตัดจริง; ชื่อเต็มยังอยู่ในข้อความของลิงก์อยู่แล้ว screen reader จึงอ่านครบ
 */
export function TruncatedName({ name, className }: { name: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    const row = el?.closest("a");
    if (!el || !row) return;
    const show = () => setOpen(el.scrollWidth > el.clientWidth);
    const hide = () => setOpen(false);
    row.addEventListener("mouseenter", show);
    row.addEventListener("mouseleave", hide);
    row.addEventListener("focus", show);
    row.addEventListener("blur", hide);
    return () => {
      row.removeEventListener("mouseenter", show);
      row.removeEventListener("mouseleave", hide);
      row.removeEventListener("focus", show);
      row.removeEventListener("blur", hide);
    };
  }, []);

  return (
    <Tooltip open={open} onOpenChange={(o) => !o && setOpen(false)}>
      <TooltipTrigger render={<span ref={ref} className={cn("block truncate", className)} />}>{name}</TooltipTrigger>
      <TooltipContent side="top" align="start" className="max-w-[min(480px,calc(100vw-32px))] text-[13px] leading-snug whitespace-normal">
        {name}
      </TooltipContent>
    </Tooltip>
  );
}
