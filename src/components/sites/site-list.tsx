import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import { formatDateTimeBE } from "@/lib/format";
import type { SiteListItem } from "@/lib/sites/load";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2.2fr)_88px_minmax(0,1fr)_64px_56px_96px_140px_20px] xl:items-center xl:gap-4";
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

function Totals({ items }: { items: SiteListItem[] }) {
  const stats = [
    { label: "สถานที่", value: fmt(items.length), unit: "แห่ง", dot: null },
    { label: "ตู้ที่เช่าตามสัญญา", value: fmt(items.reduce((n, s) => n + s.cabinets, 0)), unit: "ตู้", dot: "bg-svc-site" },
    { label: "ทรัพย์สิน / อุปกรณ์", value: fmt(items.reduce((n, s) => n + s.assets, 0)), unit: "รายการ", dot: null },
    { label: "ยังไม่มีข้อมูลทรัพย์สิน", value: fmt(items.filter((s) => s.assets === 0).length), unit: "แห่ง", dot: "bg-brand-gold" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className={cn(card, "px-5 py-4")}>
          <dt className="mb-1 flex items-center gap-2 text-sm text-ink-muted">
            {s.dot && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", s.dot)} />}
            {s.label}
          </dt>
          <dd className="text-2xl leading-tight font-semibold text-primary tabular-nums">
            {s.value} <span className="text-sm font-normal text-ink-muted">{s.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function NoAssets() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
      <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
      ยังไม่มี
    </span>
  );
}

export function SiteList({ items, filtered }: { items: SiteListItem[]; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/sites").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบสถานที่ตามตัวกรอง" : "ยังไม่มีข้อมูลสถานที่"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "สถานที่จะถูกสร้างจากรายการบริการ “สถานที่” ในสัญญา หรือเพิ่มเองด้วยปุ่ม “เพิ่มสถานที่”"}</p>
      </div>
    );
  }

  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการสถานที่" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
          <span>สถานที่</span>
          <span className="text-center">เขต</span>
          <span>จังหวัด</span>
          <span className="text-right">สัญญา</span>
          <span className="text-right">ตู้</span>
          <span className="text-right">ทรัพย์สิน</span>
          <span>แก้ไขล่าสุด</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((s) => (
            <li key={s.id}>
              <Link
                href={`/sites/${s.id}`}
                className={cn(
                  "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  COLS,
                )}
              >
                <span className="min-w-0 basis-full xl:basis-auto">
                  <span className="block font-semibold break-words text-primary">
                    {s.name}
                    {s.maybeDuplicates > 0 && (
                      <span className="ml-2 inline-flex h-5 items-center gap-1 rounded-full bg-brand-gold/15 px-2 align-middle text-xs font-medium text-primary">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-gold" />
                        อาจซ้ำ
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-sm text-ink-muted">{s.contractNos.length ? `${s.currentContracts ? "" : "เคยใช้ใน "}${s.contractNos.join(", ")}` : "ยังไม่มีสัญญา"}</span>
                </span>
                <span className="xl:text-center">{s.region ? <RegionBadge region={s.region} /> : <span className="text-sm text-ink-subtle">ไม่ระบุเขต</span>}</span>
                <span className="text-base max-xl:text-sm max-xl:text-ink-muted">{s.province ?? <span className="text-ink-subtle">—</span>}</span>
                <span className="text-sm tabular-nums xl:text-right xl:text-base">
                  {s.currentContracts}
                  <span className="text-ink-muted xl:hidden"> สัญญา</span>
                </span>
                <span className="text-sm tabular-nums xl:text-right xl:text-base">
                  {fmt(s.cabinets)}
                  <span className="text-ink-muted xl:hidden"> ตู้</span>
                </span>
                <span className="text-sm tabular-nums xl:text-right xl:text-base">
                  {s.assets ? (
                    <>
                      {s.assets}
                      <span className="text-ink-muted xl:hidden"> ทรัพย์สิน</span>
                    </>
                  ) : (
                    <NoAssets />
                  )}
                </span>
                <span className="text-sm whitespace-nowrap text-ink-muted tabular-nums">{formatDateTimeBE(s.updatedAt)}</span>
                <ChevronRight className="hidden size-4 text-ink-subtle xl:block" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
