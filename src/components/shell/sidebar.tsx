"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV, isActive } from "./nav";
import { NavIcon } from "./nav-icon";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label="Fiber Data — ไปที่ Dashboard" className={cn("relative block h-12 w-[210px] rounded-control", className)}>
      {/* ภาพต้นฉบับมีขอบขาวมาก — ครอปแบบต้นแบบ (object-cover, 50% 41%) */}
      <Image src="/brand/logo.png" alt="Fiber Data" fill sizes="210px" priority className="object-cover object-[50%_41%]" />
    </Link>
  );
}

/**
 * Sidebar 248px (DESIGN.md: Layout) — เฉพาะจอ ≥ md
 * ตรึงอยู่กับที่ (sticky เต็มความสูงจอ) ระยะกระชับให้เมนูทั้งหมดอยู่ในจอเดียว;
 * จอเตี้ยมากซ่อนสโลแกน และเลื่อนได้โดยไม่แสดง scrollbar
 * จอแคบใช้ MobileTopBar + ลิ้นชักเมนู (mobile-nav.tsx) แทน
 */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-sidebar shrink-0 flex-col border-r border-border bg-sidebar px-3.5 py-5 md:flex">
      <div className="mb-1.5 border-b border-divider px-1.5 pb-3.5">
        <Logo />
      </div>

      {/* usePathname อยู่ใต้ <Suspense> เพื่อให้หน้า dynamic route (เช่น /customers/[id]) prerender ส่วนอื่นได้ */}
      <Suspense fallback={<NavLinks pathname={null} />}>
        <ActiveNav />
      </Suspense>

      <p className="mx-3 hidden shrink-0 pt-4 text-xs leading-normal text-ink-muted [@media(min-height:700px)]:block">
        Better Connections
        <br />
        Brighter Tomorrow
      </p>
    </aside>
  );
}

export function ActiveNav({ onNavigate }: { onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

/** รายการเมนูแนวตั้ง — ใช้ทั้งใน sidebar และลิ้นชักเมนูบนมือถือ */
export function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="เมนูหลัก" className="min-h-0 flex-1 [scrollbar-width:none] overflow-x-hidden overflow-y-auto">
      <ul>
        {NAV.map((group) => (
          <li key={group.label}>
            <p className="mx-3 mt-4 mb-1 text-xs font-semibold tracking-[0.06em] text-ink-muted">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname !== null && isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-control px-3 py-2 text-base whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:min-h-10",
                        active ? "bg-primary font-medium text-primary-foreground" : "text-ink-muted hover:bg-brand-purple-tint hover:text-ink",
                      )}
                    >
                      <NavIcon d={item.icon} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}
