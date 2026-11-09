"use client";

import { Menu } from "lucide-react";
import { Suspense, useState } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActiveNav, Logo, NavLinks } from "./sidebar";

/** ปุ่ม ☰ เปิดลิ้นชักเมนูจากซ้าย (จอ < md) — เห็นเมนูครบทุกรายการ ไม่ต้องปัดแนวนอน */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="เปิดเมนูหลัก"
        className="flex size-11 shrink-0 items-center justify-center rounded-control border border-input bg-surface text-ink outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Menu className="size-5" aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px] gap-0 bg-sidebar px-3.5 py-5 data-[side=left]:w-[280px]">
        <SheetTitle className="sr-only">เมนูหลัก</SheetTitle>
        <div className="mb-1.5 border-b border-divider px-1.5 pb-3.5">
          <Logo className="w-[180px]" />
        </div>
        <Suspense fallback={<NavLinks pathname={null} onNavigate={close} />}>
          <ActiveNav onNavigate={close} />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}
