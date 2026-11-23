import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import type { BandwidthDeviceKind } from "@/generated/prisma/enums";
import type { Point } from "@/lib/bandwidth/load-points";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import { cn } from "@/lib/utils";
import { PortBar } from "./port-tone";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2fr)_88px_minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_20px] xl:items-center xl:gap-4";

/** สรุปชนิดอุปกรณ์ของจุด เช่น "Router 1 · Access Switch 2" */
export function deviceSummary(devices: { kind: BandwidthDeviceKind }[]) {
  const n = (k: BandwidthDeviceKind) => devices.filter((d) => d.kind === k).length;
  return (["ROUTER", "ACCESS_SWITCH"] as const)
    .filter(n)
    .map((k) => `${DEVICE_KIND_LABEL[k].replace(" (OT Switch)", "")} ${n(k)}`)
    .join(" · ");
}

function Totals({ items }: { items: Point[] }) {
  const sum = (f: (p: Point) => number) => items.reduce((n, p) => n + f(p), 0);
  const stats = [
    { label: "จุด", value: items.length, unit: "แห่ง", dot: null },
    { label: "อุปกรณ์", value: sum((p) => p.devices.length), unit: "ตัว", dot: null },
    { label: "port ที่ใช้งาน", value: sum((p) => p.counts.total - p.counts.free), unit: `จาก ${sum((p) => p.counts.total)} port`, dot: "bg-primary" },
    // วงจรที่ต้นทางและปลายทางเป็นจุดทั้งคู่อยู่ในสองจุด — นับครั้งเดียว
    { label: "วงจรตามสัญญา", value: new Set(items.flatMap((p) => p.circuits.map((c) => `${c.contractId}|${c.origin}|${c.destination ?? ""}`))).size, unit: "วงจร", dot: "bg-svc-bw" },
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

/** รายการจุด Bandwidth (สถานที่) เหมือนหน้า Fiber optic — กดเข้าไปดูอุปกรณ์ port และสัญญาของจุดนั้น */
export function PointList({ items, filtered }: { items: Point[]; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/bandwidth").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบจุดตามตัวกรอง" : "ยังไม่มีจุด Bandwidth"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "จุดคือสถานที่ที่มีอุปกรณ์ Bandwidth หรือเป็นต้นทาง/ปลายทางของวงจรในสัญญา — เพิ่มอุปกรณ์ด้วยปุ่ม “เพิ่มอุปกรณ์”"}</p>
      </div>
    );
  }
  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการจุด Bandwidth" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
          <span>จุด (สถานที่)</span>
          <span className="text-center">เขต</span>
          <span>อุปกรณ์</span>
          <span>การใช้ port</span>
          <span>สัญญา</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((p) => (
            <li key={p.id}>
              <Link
                href={`/bandwidth/${p.id}`}
                className={cn(
                  "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  COLS,
                )}
              >
                <span className="min-w-0 basis-full xl:basis-auto">
                  <span className="block font-semibold break-words text-primary">{p.name}</span>
                  <span className="block truncate text-sm text-ink-muted">{[p.province, p.circuits.length ? `${p.circuits.length} วงจร` : null].filter(Boolean).join(" · ") || "—"}</span>
                </span>
                <span className="xl:text-center">{p.region ? <RegionBadge region={p.region} /> : <span className="text-sm text-ink-subtle">ไม่ระบุเขต</span>}</span>
                <span className="min-w-0 text-sm xl:text-base">
                  {p.devices.length ? (
                    <>
                      {deviceSummary(p.devices)}
                      <span className="block truncate text-sm text-ink-muted">{p.devices.map((d) => d.name).join(", ")}</span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
                      <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
                      ยังไม่มีอุปกรณ์
                    </span>
                  )}
                </span>
                <span className="flex min-w-40 flex-col gap-1 max-xl:basis-full">
                  {p.counts.total ? (
                    <>
                      <span className="text-sm tabular-nums">
                        <span className="font-semibold">{p.counts.total - p.counts.free}</span>
                        <span className="text-ink-muted"> / {p.counts.total} port ใช้งาน</span>
                      </span>
                      <PortBar counts={p.counts} />
                    </>
                  ) : (
                    <span className="text-sm text-ink-subtle">—</span>
                  )}
                </span>
                <p className="min-w-0 text-sm">
                  {p.contracts.length ? (
                    <>
                      <span className="text-ink-muted xl:hidden">สัญญา </span>
                      <span className="font-medium">{p.contracts.map((c) => c.contractNo).join(", ")}</span>
                      <span className="block truncate text-ink-muted">{[...new Set(p.contracts.map((c) => c.companyName))].join(", ")}</span>
                    </>
                  ) : (
                    <span className="text-ink-subtle">ยังไม่มีสัญญา</span>
                  )}
                </p>
                <ChevronRight className="hidden size-4 text-ink-subtle xl:block" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
