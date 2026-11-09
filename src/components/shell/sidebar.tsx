"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV, isActive } from "./nav";
import { NavIcon } from "./nav-icon";

/**
 * Sidebar 248px (DESIGN.md: Layout)
 * จอแคบ (< md): ขึ้นไปอยู่ด้านบนเต็มความกว้าง เมนูเลื่อนแนวนอน
 */
export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-sidebar px-3.5 py-4 md:sticky md:top-0 md:h-dvh md:w-sidebar md:border-r md:border-b-0 md:py-[22px]">
      <div className="mb-1.5 border-b border-divider px-1.5 pb-3.5">
        <Link href="/" aria-label="Fiber Data — ไปที่ Dashboard" className="block w-fit rounded-control">
          <Image
            src="/brand/logo.png"
            alt="Fiber Data"
            width={210}
            height={48}
            priority
            className="h-12 w-[210px] object-cover object-[50%_41%]"
          />
        </Link>
      </div>

      <nav aria-label="เมนูหลัก" className="-mx-3.5 [scrollbar-width:none] overflow-x-auto px-3.5 md:mx-0 md:[scrollbar-width:thin] md:flex-1 md:overflow-y-auto md:px-0">
        <ul className="flex gap-1 md:block">
          {NAV.map((group) => (
            <li key={group.label} className="contents md:block">
              <p className="mx-3 mt-5 mb-1.5 hidden text-xs font-semibold tracking-[0.06em] text-ink-muted md:block">
                {group.label}
              </p>
              <ul className="contents md:block md:space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href} className="shrink-0">
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center gap-3 rounded-control px-3 py-2.5 text-[15px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                          active
                            ? "bg-primary font-medium text-primary-foreground"
                            : "text-ink-muted hover:bg-brand-purple-tint hover:text-ink",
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

      <p className="mx-3 mt-auto hidden pt-6 text-[13px] leading-normal text-ink-muted md:block">
        Better Connections
        <br />
        Brighter Tomorrow
      </p>
    </aside>
  );
}
