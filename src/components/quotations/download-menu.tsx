"use client";

import { ChevronDown, FileDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const FORMATS = [
  { value: "docx", label: "Word (.docx)" },
  { value: "pdf", label: "PDF (.pdf)" },
] as const;

/** ปุ่มดาวน์โหลดเดียว เลือกชนิดไฟล์ (Word / PDF) จากเมนู */
export function DownloadMenu({ id }: { id: string }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={buttonVariants({ size: "lg" })}>
        <FileDown aria-hidden="true" /> ดาวน์โหลด <ChevronDown className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[200px] rounded-xl p-1.5 shadow-menu ring-border">
        {FORMATS.map((f) => (
          <DropdownMenuItem key={f.value} render={<a href={`/api/quotations/${id}/export?format=${f.value}`} />} className="rounded-lg px-3 py-2.5 text-sm">
            {f.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
