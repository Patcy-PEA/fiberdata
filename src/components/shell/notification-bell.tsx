"use client";

import { Bell, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { markAllNotificationsRead } from "@/app/actions/notifications";
import { NotificationRow } from "@/components/notifications/notification-row";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotifView } from "@/lib/notifications/load";

/**
 * กระดิ่งแจ้งเตือน — แสดง "ยังไม่อ่าน" ก่อน แล้วตามด้วย "อ่านแล้ว" รวมไม่เกิน 10 รายการ
 * (ที่เหลือดูได้ในหน้า /notifications แยกตามประเภท)
 */
export function NotificationBell({ items, unreadCount, total }: { items: NotifView[]; unreadCount: number; total: number }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const unread = items.filter((i) => i.unread);
  const read = items.filter((i) => !i.unread);
  const close = () => setOpen(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={unreadCount ? `การแจ้งเตือน (ยังไม่อ่าน ${unreadCount} รายการ)` : "การแจ้งเตือน"}
        className="relative flex size-11 items-center justify-center rounded-control border border-input bg-surface text-ink transition-colors outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Bell className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-brand-gold px-1 text-[11px] leading-none font-bold text-primary"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[min(420px,calc(100vw-24px))] gap-0 rounded-xl p-0 shadow-menu ring-border">
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3">
          <p className="text-base font-semibold">การแจ้งเตือน</p>
          <button
            type="button"
            onClick={() => start(async () => void (await markAllNotificationsRead()))}
            disabled={unreadCount === 0 || pending}
            className="min-h-9 rounded-md px-1.5 text-sm text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:text-ink-muted disabled:no-underline"
          >
            อ่านทั้งหมด
          </button>
        </div>

        {items.length === 0 ? (
          <p className="border-t border-divider px-4 py-10 text-center text-sm text-ink-muted">ไม่มีการแจ้งเตือน</p>
        ) : (
          <div className="max-h-[min(540px,calc(100dvh-190px))] overflow-y-auto overscroll-contain border-t border-divider px-1.5 pb-1.5">
            {unread.length > 0 && <Section label="ยังไม่อ่าน" count={unreadCount} items={unread} onNavigate={close} />}
            {read.length > 0 && <Section label="อ่านแล้ว" items={read} onNavigate={close} />}
          </div>
        )}

        <Link
          href="/notifications"
          onClick={close}
          className="flex min-h-11 items-center justify-center gap-1 rounded-b-xl border-t border-divider text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          ดูทั้งหมดแยกตามประเภท{total > items.length ? ` (${total})` : ""} <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </PopoverContent>
    </Popover>
  );
}

function Section({ label, count, items, onNavigate }: { label: string; count?: number; items: NotifView[]; onNavigate: () => void }) {
  return (
    <section aria-label={label}>
      <h3 className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-ink-muted">
        {label}
        {count ? ` (${count})` : ""}
      </h3>
      <ul>
        {items.map((n) => (
          <NotificationRow key={n.id} n={n} onNavigate={onNavigate} />
        ))}
      </ul>
    </section>
  );
}

export function NotificationBellSkeleton() {
  return (
    <div aria-hidden="true" className="flex size-11 items-center justify-center rounded-control border border-input bg-surface text-ink-muted">
      <Bell className="size-[19px]" strokeWidth={1.8} />
    </div>
  );
}
