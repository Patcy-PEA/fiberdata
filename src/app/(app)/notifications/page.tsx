import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MarkReadButton } from "@/components/notifications/mark-read-button";
import { CATEGORY_STYLE } from "@/components/notifications/category-style";
import { NotificationRow } from "@/components/notifications/notification-row";
import { PageHeader } from "@/components/shell/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { CATEGORY_LABEL, RETENTION_MONTHS, tabsFor, type NotifCategory } from "@/lib/notifications/categories";
import { loadNotificationRows, toViews, type NotifRow } from "@/lib/notifications/load";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "การแจ้งเตือน · Fiber Data" };

const PAGE_SIZE = 30;
type Status = "all" | "unread" | "read";
const STATUS_LABEL: Record<Status, string> = { all: "ทั้งหมด", unread: "ยังไม่อ่าน", read: "อ่านแล้ว" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function href(cat: NotifCategory | undefined, status: Status, limit?: number): `/notifications${string}` {
  const q = new URLSearchParams();
  if (cat) q.set("cat", cat);
  if (status !== "all") q.set("status", status);
  if (limit && limit > PAGE_SIZE) q.set("limit", String(limit));
  const s = q.toString();
  return `/notifications${s ? `?${s}` : ""}`;
}

const tabClass = (active: boolean) =>
  cn(
    "flex min-h-11 shrink-0 items-center gap-2.5 rounded-control px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    active ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-brand-purple-soft",
  );

function Count({ n, unread, active }: { n: number; unread: number; active: boolean }) {
  return (
    <span className="ml-auto flex items-center gap-1.5 pl-1 text-xs">
      {unread > 0 && (
        <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-bold", active ? "bg-brand-gold text-primary" : "bg-brand-gold/20 text-primary")}>
          <span className="sr-only">ยังไม่อ่าน </span>
          {unread}
        </span>
      )}
      <span className={active ? "text-primary-foreground/80" : "text-ink-muted"}>{n}</span>
    </span>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/notifications">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const user = await getCurrentUser();
  const now = new Date();
  const all = await loadNotificationRows(user.unit, now);

  const tabs = tabsFor(user.unit, new Set(all.map((r) => r.category)));
  const catParam = one(sp.cat);
  const cat = tabs.find((c) => c === catParam);
  const statusParam = one(sp.status);
  const status: Status = statusParam === "unread" || statusParam === "read" ? statusParam : "all";
  const limit = Math.min(Math.max(Number(one(sp.limit)) || PAGE_SIZE, PAGE_SIZE), 1000);

  const inCat = cat ? all.filter((r) => r.category === cat) : all;
  const counts = (rows: NotifRow[]) => ({ n: rows.length, unread: rows.filter((r) => r.unread).length });
  const scope = counts(inCat);
  const filtered = inCat.filter((r) => (status === "unread" ? r.unread : status === "read" ? !r.unread : true));
  // ยังไม่อ่านขึ้นก่อน แล้วตามด้วยอ่านแล้ว (ในแต่ละกลุ่มเรียงใหม่ → เก่า)
  const ordered = [...filtered.filter((r) => r.unread), ...filtered.filter((r) => !r.unread)];
  const shown = ordered.slice(0, limit);
  const views = await toViews(shown, now);
  const unreadViews = views.filter((v) => v.unread);
  const readViews = views.filter((v) => !v.unread);
  const remaining = ordered.length - shown.length;

  return (
    <div className="grid gap-6 lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start">
      <nav
        aria-label="ประเภทการแจ้งเตือน"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:rounded-card lg:border lg:border-border lg:bg-card lg:p-2 lg:shadow-card"
      >
        <Link href={href(undefined, status)} aria-current={!cat ? "page" : undefined} className={tabClass(!cat)}>
          ทั้งหมด
          <Count {...counts(all)} active={!cat} />
        </Link>
        {tabs.map((c) => {
          const Icon = CATEGORY_STYLE[c].icon;
          const active = cat === c;
          return (
            <Link key={c} href={href(c, status)} aria-current={active ? "page" : undefined} className={tabClass(active)}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{CATEGORY_LABEL[c]}</span>
              <Count {...counts(all.filter((r) => r.category === c))} active={active} />
            </Link>
          );
        })}
      </nav>

      <section aria-label="รายการแจ้งเตือน" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div role="group" aria-label="สถานะการอ่าน" className="flex rounded-control border border-input bg-surface p-0.5">
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
              <Link
                key={s}
                href={href(cat, s)}
                aria-current={status === s ? "true" : undefined}
                className={cn(
                  "flex min-h-10 items-center rounded-[8px] px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  status === s ? "bg-brand-purple-tint font-semibold text-primary" : "text-ink-muted hover:text-primary",
                )}
              >
                {STATUS_LABEL[s]}
                {s === "unread" && scope.unread > 0 ? ` (${scope.unread})` : ""}
              </Link>
            ))}
          </div>
          <div className="ml-auto">
            <MarkReadButton category={cat} count={scope.unread} label={cat ? `อ่านทั้งหมวด “${CATEGORY_LABEL[cat]}”` : "อ่านทั้งหมด"} />
          </div>
        </div>

        {views.length === 0 ? (
          <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
            <p className="mb-1 text-lg font-semibold">{all.length === 0 ? "ยังไม่มีการแจ้งเตือน" : "ไม่มีรายการในตัวกรองนี้"}</p>
            <p className="text-sm text-ink-muted">{status === "unread" ? "อ่านครบทุกรายการแล้ว" : "การแจ้งเตือนใหม่จะแสดงที่นี่"}</p>
          </div>
        ) : (
          <div className="rounded-card border border-border bg-card p-1.5 shadow-card">
            {unreadViews.length > 0 && <Group label="ยังไม่อ่าน" count={scope.unread} items={unreadViews} />}
            {readViews.length > 0 && <Group label="อ่านแล้ว" items={readViews} />}
          </div>
        )}

        {remaining > 0 && (
          <div className="mt-4 text-center">
            <Link
              href={href(cat, status, limit + PAGE_SIZE)}
              scroll={false}
              className="inline-flex min-h-11 items-center rounded-control border border-input bg-surface px-5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              ดูเพิ่ม (อีก {remaining} รายการ)
            </Link>
          </div>
        )}
        <p className="mt-4 text-center text-xs text-ink-muted">แสดงการแจ้งเตือนย้อนหลัง {RETENTION_MONTHS} เดือน — รายการที่เก่ากว่านั้นจะถูกลบอัตโนมัติ</p>
      </section>
    </div>
  );
}

function Group({ label, count, items }: { label: string; count?: number; items: Awaited<ReturnType<typeof toViews>> }) {
  return (
    <section aria-label={label}>
      <h2 className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-ink-muted">
        {label}
        {count ? ` (${count})` : ""}
      </h2>
      <ul>
        {items.map((n) => (
          <NotificationRow key={n.id} n={n} variant="page" />
        ))}
      </ul>
    </section>
  );
}

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <>
      <PageHeader title="การแจ้งเตือน" description={`แยกตามประเภท · ย้อนหลัง ${RETENTION_MONTHS} เดือน`} />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
