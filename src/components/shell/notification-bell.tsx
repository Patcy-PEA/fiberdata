"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { markAllNotificationsRead } from "@/app/actions/notifications";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type BellItem = {
  id: string;
  text: string;
  timeLabel: string;
  unread: boolean;
  /** เส้นทางภายใน (ขึ้นต้น "/") — มีค่าแล้วแสดงรายการเป็นลิงก์ */
  href?: string;
  /** สีจุด: gold = เรื่องสำคัญ/สัญญา, navy = เทคนิค */
  tone: "gold" | "navy";
};

/** กระดิ่งแจ้งเตือน (DESIGN.md: Dashboard ข้อ 6) */
export function NotificationBell({ items }: { items: BellItem[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [optimisticRead, setOptimisticRead] = useState(false);
  const unread = optimisticRead ? 0 : items.filter((i) => i.unread).length;
  const markRead = () => {
    setOptimisticRead(true);
    start(async () => {
      await markAllNotificationsRead();
      setOptimisticRead(false);
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={unread ? `การแจ้งเตือน (ยังไม่อ่าน ${unread} รายการ)` : "การแจ้งเตือน"}
        className="relative flex size-11 items-center justify-center rounded-control border border-input bg-surface text-ink transition-colors outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Bell className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-[11px] size-2 rounded-full border-[1.5px] border-surface bg-brand-gold"
          />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[340px] gap-0 rounded-xl p-1.5 shadow-menu ring-border">
        <div className="flex items-center justify-between px-2.5 pt-2 pb-2.5">
          <p className="text-base font-semibold">การแจ้งเตือน</p>
          <button
            type="button"
            onClick={markRead}
            disabled={unread === 0 || pending}
            className="rounded-md p-1 text-sm text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:text-ink-muted disabled:no-underline"
          >
            ทำเครื่องหมายว่าอ่านแล้ว
          </button>
        </div>
        {items.length === 0 ? (
          <p className="border-t border-divider px-2.5 py-6 text-center text-sm text-ink-muted">ไม่มีการแจ้งเตือน</p>
        ) : (
          <ul>
            {items.map((n) => {
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-[7px] size-2 shrink-0 rounded-full",
                      !n.unread || optimisticRead ? "bg-input" : n.tone === "gold" ? "bg-brand-gold" : "bg-primary",
                    )}
                  />
                  <div>
                    <p className="text-sm leading-[1.45]">
                      {n.unread && !optimisticRead && <span className="sr-only">ยังไม่อ่าน: </span>}
                      {n.text}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">{n.timeLabel}</p>
                  </div>
                </>
              );
              return (
                <li key={n.id} className="border-t border-divider">
                  {n.href ? (
                    <Link
                      href={n.href}
                      onClick={() => setOpen(false)}
                      className="flex gap-2.5 rounded-md p-2.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-2.5 p-2.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function NotificationBellSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex size-11 items-center justify-center rounded-control border border-input bg-surface text-ink-muted"
    >
      <Bell className="size-[19px]" strokeWidth={1.8} />
    </div>
  );
}
