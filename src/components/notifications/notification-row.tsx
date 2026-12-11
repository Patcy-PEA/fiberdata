"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { markNotificationRead } from "@/app/actions/notifications";
import { CATEGORY_STYLE } from "./category-style";
import type { NotifView } from "@/lib/notifications/load";
import { cn } from "@/lib/utils";

/**
 * แถวแจ้งเตือน — 2 บรรทัด: (1) ประโยคสั้น + วันที่ (2) บริษัท/เส้นทาง + ปุ่มจัดการ
 * ทั้งแถวกดไปหน้าที่เกี่ยวข้อง (stretched link) และทำเครื่องหมายว่าอ่านแล้วให้อัตโนมัติ
 * variant "page" มีปุ่มจัดการจริงและปุ่ม "อ่านแล้ว" แยก
 */
export function NotificationRow({ n, variant = "bell", onNavigate }: { n: NotifView; variant?: "bell" | "page"; onNavigate?: () => void }) {
  const [pending, start] = useTransition();
  const { icon: Icon, tone } = CATEGORY_STYLE[n.category];
  const page = variant === "page";
  const open = () => {
    if (n.unread) void markNotificationRead(n.ids, false);
    onNavigate?.();
  };

  const title = (
    <p className={cn("min-w-0 flex-1", n.subject || n.who ? "truncate" : "line-clamp-2", page ? "text-[15px]" : "text-sm", n.unread ? "font-semibold text-foreground" : "text-ink-muted")} title={n.text}>
      {n.unread && <span className="sr-only">ยังไม่อ่าน: </span>}
      {n.text}
    </p>
  );

  return (
    <li className="relative border-t border-divider first:border-t-0">
      <div className={cn("flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors", n.unread && "bg-brand-purple-soft", n.href && "hover:bg-brand-purple-tint/60")}>
        <span aria-hidden="true" className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", tone, !n.unread && "opacity-60")}>
          <Icon className="size-4" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {n.href ? (
              <Link href={n.href} onClick={open} className="flex min-w-0 flex-1 outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">
                {title}
              </Link>
            ) : (
              title
            )}
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-ink-muted">
              {n.unread && <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />}
              {n.dateLabel}
            </span>
          </div>
          {n.who && (
            <p className={cn("mt-0.5 line-clamp-2 text-sm break-words", n.unread ? "font-medium text-foreground" : "text-ink-muted")}>
              {[n.who.company, n.who.contractNo && `สัญญา ${n.who.contractNo}`, n.who.detail].filter(Boolean).join(" · ")}
            </p>
          )}
          {(n.subject || n.actionLabel) && (
            <div className="mt-0.5 flex min-h-6 items-center gap-2">
              <p className="min-w-0 flex-1 line-clamp-2 text-xs text-ink-muted" title={n.subject}>
                {n.subject}
              </p>
              {n.actionLabel && <ActionChip n={n} page={page} onOpen={open} />}
            </div>
          )}
        </div>
        {page && n.unread && (
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => void (await markNotificationRead(n.ids)))}
            aria-label="ทำเครื่องหมายว่าอ่านแล้ว"
            title="ทำเครื่องหมายว่าอ่านแล้ว"
            className="relative z-10 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-tint hover:text-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <Check className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

const chip = "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap";

function ActionChip({ n, page, onOpen }: { n: NotifView; page: boolean; onOpen: () => void }) {
  if (n.actionDone) {
    return (
      <span className={cn(chip, "bg-success/10 font-medium text-success")}>
        <Check className="size-3" aria-hidden="true" /> ดำเนินการแล้ว
      </span>
    );
  }
  const body = (
    <>
      {n.actionLabel} <span aria-hidden="true">→</span>
    </>
  );
  // หน้าเต็ม: ปุ่มจริงที่กดได้อยู่เหนือลิงก์ทั้งแถว; กระดิ่ง: ป้ายบอกว่ากดแล้วทำอะไรต่อ (ทั้งแถวเป็นลิงก์อยู่แล้ว)
  return page && n.href ? (
    <Link href={n.href} onClick={onOpen} className={cn(chip, "relative z-10 bg-button-gold text-primary outline-none hover:brightness-90 focus-visible:ring-2 focus-visible:ring-ring")}>
      {body}
    </Link>
  ) : (
    <span className={cn(chip, "bg-button-gold text-primary")}>{body}</span>
  );
}
