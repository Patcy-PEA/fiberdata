import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import type { DeviceListItem } from "@/lib/bandwidth/load";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PortBar } from "./port-tone";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2fr)_88px_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_140px_20px] xl:items-center xl:gap-4";

function Totals({ items }: { items: DeviceListItem[] }) {
  const sum = (f: (d: DeviceListItem) => number) => items.reduce((n, d) => n + f(d), 0);
  const stats = [
    { label: "อุปกรณ์", value: items.length, unit: "ตัว", dot: null },
    { label: "port ที่คู่สัญญาใช้", value: sum((d) => d.counts.customer), unit: "port", dot: "bg-primary" },
    { label: "port ระบบงาน กฟภ. / อื่น ๆ", value: sum((d) => d.counts.pea + d.counts.other), unit: "port", dot: "bg-svc-wl" },
    { label: "port ว่าง", value: sum((d) => d.counts.free), unit: `จาก ${sum((d) => d.counts.total)} port`, dot: null },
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
            {s.value.toLocaleString("en-US")} <span className="text-sm font-normal text-ink-muted">{s.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function DeviceList({ items, filtered }: { items: DeviceListItem[]; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/bandwidth").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบอุปกรณ์ตามตัวกรอง" : "ยังไม่มีอุปกรณ์ Bandwidth"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "เพิ่ม Router หรือ Access Switch ที่ติดตั้งในสถานที่ด้วยปุ่ม “เพิ่มอุปกรณ์” แล้วกำหนดว่า port ไหนใครใช้"}</p>
      </div>
    );
  }

  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการอุปกรณ์ Bandwidth" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
          <span>อุปกรณ์ / สถานที่</span>
          <span className="text-center">เขต</span>
          <span>ชนิด</span>
          <span>การใช้ port</span>
          <span>คู่สัญญา</span>
          <span>แก้ไขล่าสุด</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((d) => (
            <li key={d.id}>
              <Link
                href={`/bandwidth/${d.id}`}
                className={cn(
                  "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  COLS,
                )}
              >
                <span className="min-w-0 basis-full xl:basis-auto">
                  <span className="block font-semibold break-words text-primary">{d.name}</span>
                  <span className="block truncate text-sm text-ink-muted">{d.site.name}</span>
                </span>
                <span className="xl:text-center">{d.region ? <RegionBadge region={d.region} /> : <span className="text-sm text-ink-subtle">ไม่ระบุเขต</span>}</span>
                <span className="text-sm text-ink-muted xl:text-base xl:text-ink">{DEVICE_KIND_LABEL[d.kind]}</span>
                <span className="flex min-w-40 flex-col gap-1 max-xl:basis-full">
                  <span className="text-sm tabular-nums">
                    <span className="font-semibold">{d.counts.total - d.counts.free}</span>
                    <span className="text-ink-muted"> / {d.counts.total} port ใช้งาน</span>
                  </span>
                  <PortBar counts={d.counts} />
                </span>
                <span className="min-w-0 truncate text-sm text-ink-muted">{d.customers.length ? d.customers.join(", ") : <span className="text-ink-subtle">—</span>}</span>
                <span className="text-sm whitespace-nowrap text-ink-muted tabular-nums">{formatDateTimeBE(d.updatedAt)}</span>
                <ChevronRight className="hidden size-4 text-ink-subtle xl:block" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
