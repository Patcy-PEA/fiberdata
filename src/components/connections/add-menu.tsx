"use client";

import { ChevronDown, FilePlus2, PencilLine, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const OPTIONS = [
  { href: "/connections/new?mode=form", title: "กรอกในระบบ", desc: "กรอกผลตรวจสอบและรายการบริการ", icon: PencilLine },
  { href: "/connections/new?mode=file", title: "แนบไฟล์ที่บริษัทกรอกมา", desc: "แนบไฟล์แล้วเป็นใบร่าง", icon: FilePlus2 },
] as const;

/** ปุ่ม "เพิ่มใบยืนยัน" เปิดเมนูให้เลือกวิธี: กรอกในระบบ หรือแนบไฟล์ */
export function AddMenu() {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={buttonVariants({ size: "lg" })}>
        <Plus aria-hidden="true" /> เพิ่มใบยืนยัน <ChevronDown className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[280px] rounded-xl p-1.5 shadow-menu ring-border">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 pt-2 pb-1 text-xs font-medium text-ink-muted">เลือกวิธีเพิ่มใบยืนยัน</DropdownMenuLabel>
          {OPTIONS.map((o) => (
            <DropdownMenuItem key={o.href} render={<a href={o.href} />} className="flex items-start gap-3 rounded-lg px-3 py-2.5">
              <o.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="flex flex-col">
                <span className="text-sm font-semibold text-primary">{o.title}</span>
                <span className="text-xs text-ink-muted">{o.desc}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
