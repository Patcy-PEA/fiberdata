import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import { formatKm, totalsOf, type SegmentListItem } from "@/lib/fiber/compute";
import { CABLE_LABEL } from "@/lib/fiber/labels";
import { cn } from "@/lib/utils";
import { CORE_DOT, CoreBar } from "./core-tone";

const COLS = "xl:grid xl:grid-cols-[minmax(0,2.4fr)_72px_96px_88px_minmax(0,1.3fr)_minmax(0,1fr)_20px] xl:items-center xl:gap-4";

const card = "rounded-card border border-border bg-card shadow-card";

/** ยอดรวมของรายการที่แสดง — "รอระบุ" แยกจาก "ว่าง" (REQUIREMENTS §3) */
function Totals({ items }: { items: SegmentListItem[] }) {
  const t = totalsOf(items);
  const stats = [
    { label: "เส้นทาง", value: t.segments.toLocaleString("en-US"), unit: `เส้น · ${formatKm(t.distanceKm)} km`, dot: null },
    { label: "core ใช้งาน", value: t.cores.inUse.toLocaleString("en-US"), unit: `จาก ${t.cores.total.toLocaleString("en-US")} core`, dot: CORE_DOT.IN_USE },
    { label: "core รอระบุ", value: t.cores.pending.toLocaleString("en-US"), unit: "core", dot: CORE_DOT.PENDING },
    { label: "core ว่าง", value: t.cores.free.toLocaleString("en-US"), unit: "core", dot: cn(CORE_DOT.FREE, "ring-1 ring-ink-subtle/40") },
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

export function SegmentList({ items, total, filtered }: { items: SegmentListItem[]; total: number; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/fiber").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบเส้นทางตามตัวกรอง" : "ยังไม่มีข้อมูลเส้นทาง"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "เพิ่มเส้นทางแรกด้วยปุ่ม “เพิ่มเส้นทาง” หรือสร้างจากรายการบริการในสัญญา"}</p>
      </div>
    );
  }

  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการเส้นทาง Fiber" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
          <span>เส้นทาง (ต้นทาง → ปลายทาง)</span>
          <span className="text-center">เขต</span>
          <span className="text-center">ชนิดสาย</span>
          <span className="text-right">ระยะทาง</span>
          <span>การใช้ core</span>
          <span>สัญญา</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((s) => {
            const place = [s.district, s.province].filter(Boolean).join(" · ");
            return (
              <li key={s.id}>
                <Link
                  href={`/fiber/${s.id}`}
                  className={`group relative flex flex-col gap-2.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
                >
                  <div className="min-w-0 pr-8 xl:pr-0">
                    <p className="font-semibold break-words text-primary">
                      {s.nodeA} <span className="font-normal text-ink-subtle">→</span> {s.nodeB}
                    </p>
                    {place && <p className="mt-0.5 truncate text-sm text-ink-muted">{place}</p>}
                  </div>
                  <div className={s.region ? "flex xl:justify-center" : "hidden xl:flex xl:justify-center"}>
                    {s.region ? <RegionBadge region={s.region} /> : <span className="text-sm text-ink-subtle">—</span>}
                  </div>
                  <p className="text-sm xl:text-center">
                    <span className="text-ink-muted xl:hidden">ชนิดสาย </span>
                    {s.cableType ? CABLE_LABEL[s.cableType] : <span className="text-ink-subtle">ไม่ระบุ</span>}
                  </p>
                  <p className="text-sm whitespace-nowrap tabular-nums xl:text-right">
                    <span className="text-ink-muted xl:hidden">ระยะทาง </span>
                    <span className="font-semibold">{formatKm(s.distanceKm)}</span>
                    <span className="text-ink-muted"> km</span>
                  </p>
                  <div className="min-w-0">
                    <CoreBar counts={s.cores} className="mb-1.5 max-w-64" />
                    <p className="text-sm text-ink-muted tabular-nums">
                      ใช้งาน <span className="font-semibold text-ink">{s.cores.inUse}</span>
                      {s.cores.pending > 0 && (
                        <>
                          {" · "}รอระบุ <span className="font-semibold text-ink">{s.cores.pending}</span>
                        </>
                      )}
                      {" · "}ว่าง <span className="font-semibold text-ink">{s.cores.free}</span>
                      <span> / {s.cores.total}</span>
                    </p>
                  </div>
                  <p className="min-w-0 text-sm">
                    {s.contractNos.length ? (
                      <>
                        <span className="text-ink-muted xl:hidden">สัญญา </span>
                        <span className="font-medium">{s.contractNos.join(", ")}</span>
                        <span className="block truncate text-ink-muted">{s.companies.join(", ")}</span>
                      </>
                    ) : (
                      <span className="text-ink-subtle">ยังไม่มีสัญญา</span>
                    )}
                  </p>
                  <ChevronRight className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
          แสดง {items.length} จาก {total} เส้นทาง · “รอระบุ” = core ที่สัญญาขอแล้วแต่ยังไม่ระบุเลข (ไม่นับรวมกับว่าง)
        </p>
      </section>
    </>
  );
}
