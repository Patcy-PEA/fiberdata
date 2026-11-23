import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { CORE_DOT } from "@/components/fiber/core-tone";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import { totalsOf, type RouteListItem } from "@/lib/ducts/compute";
import { formatKm } from "@/lib/fiber/compute";
import { cn } from "@/lib/utils";
import { SubductBar } from "./subduct-bar";

const COLS = "xl:grid xl:grid-cols-[minmax(0,2.6fr)_72px_96px_80px_minmax(0,1.6fr)_20px] xl:items-center xl:gap-4";
const card = "rounded-card border border-border bg-card shadow-card";
const n = (v: number) => v.toLocaleString("en-US");

/** ยอดรวมของรายการที่แสดง — ท่อย่อยไม่มีเลข นับเฉพาะเช่า/คงเหลือ */
function Totals({ items }: { items: RouteListItem[] }) {
  const t = totalsOf(items);
  const stats = [
    { label: "จุด/เส้นทาง", value: n(t.routes), unit: `จุด · ${formatKm(t.distanceKm)} km`, dot: null },
    { label: "เช่าไปแล้ว", value: n(t.rented), unit: `จาก ${n(t.total)} ท่อย่อย`, dot: CORE_DOT.IN_USE },
    { label: "คงเหลือ", value: n(t.free), unit: "ท่อย่อย", dot: cn(CORE_DOT.FREE, "ring-1 ring-ink-subtle/40") },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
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

export function RouteList({ items, total, filtered }: { items: RouteListItem[]; total: number; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/ducts").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบจุดตามตัวกรอง" : "ยังไม่มีข้อมูลท่อร้อยสาย"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "เพิ่มจุดแรกด้วยปุ่ม “เพิ่มจุด” หรือสร้างจากรายการท่อร้อยสายในสัญญา"}</p>
      </div>
    );
  }

  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการจุดท่อร้อยสาย" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
          <span>จุด/เส้นทาง (ต้นทาง → ปลายทาง)</span>
          <span className="text-center">เขต</span>
          <span className="text-right">ระยะทาง</span>
          <span className="text-center">ท่อใหญ่</span>
          <span>ท่อย่อย (เช่า / คงเหลือ)</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                href={`/ducts/${r.id}`}
                className={`group relative flex flex-col gap-2.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
              >
                <div className="min-w-0 pr-8 xl:pr-0">
                  <p className="font-semibold break-words text-primary">
                    {r.origin}
                    {r.destination ? (
                      <>
                        {" "}
                        <span className="font-normal text-ink-subtle">→</span> {r.destination}
                      </>
                    ) : (
                      <span className="ml-2 inline-flex h-5 items-center rounded-full bg-brand-purple-tint px-2 align-middle text-xs font-medium text-primary">จุดเดียว</span>
                    )}
                  </p>
                  {r.province && <p className="mt-0.5 truncate text-sm text-ink-muted">{r.province}</p>}
                </div>
                <div className={r.region ? "flex xl:justify-center" : "hidden xl:flex xl:justify-center"}>
                  {r.region ? <RegionBadge region={r.region} /> : <span className="text-sm text-ink-subtle">—</span>}
                </div>
                <p className="text-sm whitespace-nowrap tabular-nums xl:text-right">
                  <span className="text-ink-muted xl:hidden">ระยะทาง </span>
                  <span className="font-semibold">{formatKm(r.distanceKm)}</span>
                  <span className="text-ink-muted"> km</span>
                </p>
                <p className="text-sm tabular-nums xl:text-center">
                  <span className="text-ink-muted xl:hidden">ท่อใหญ่ </span>
                  {r.mainDucts}
                </p>
                <div className="min-w-0">
                  <SubductBar counts={r.subducts} className="mb-1.5 max-w-64" />
                  <p className="text-sm text-ink-muted tabular-nums">
                    เช่า <span className="font-semibold text-ink">{r.subducts.rented}</span>
                    {" · "}คงเหลือ <span className="font-semibold text-ink">{r.subducts.free}</span>
                    <span> / {r.subducts.total}</span>
                  </p>
                </div>
                <ChevronRight className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
          แสดง {items.length} จาก {total} จุด · ท่อใหญ่ละ 3 ท่อย่อย — ท่อย่อยไม่มีเลข นับเฉพาะจำนวนที่เช่าและคงเหลือ
        </p>
      </section>
    </>
  );
}
