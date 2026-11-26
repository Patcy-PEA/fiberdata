import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { navItem } from "@/components/shell/nav";
import { NavIcon } from "@/components/shell/nav-icon";
import type { CircuitRow } from "@/lib/bandwidth/load-circuits";
import { formatBaht } from "@/lib/billing";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2.2fr)_72px_104px_120px_minmax(0,1.6fr)_minmax(0,1.2fr)_20px] xl:items-center xl:gap-4";
const mbpsText = (r: CircuitRow) =>
  r.mbps ? `${Number(r.mbps).toLocaleString("en-US", { maximumFractionDigits: 2 })} Mbps${(r.circuitCount ?? 1) > 1 ? ` × ${r.circuitCount}` : ""}` : "—";

/** ยอดรวมหน้า Bandwidth: วงจรตามสัญญา / ยังไม่กำหนด port / อุปกรณ์ / port ที่ใช้ / port ที่จอง (แยกจากที่ใช้) */
export function CircuitTotals({ rows, devices }: { rows: CircuitRow[]; devices: { devices: number; ports: number; used: number; reserved: number } }) {
  const stats = [
    { label: "วงจรตามสัญญา", value: rows.length.toLocaleString("en-US"), unit: "วงจร", dot: "bg-svc-bw" },
    { label: "ยังไม่กำหนด port", value: rows.filter((r) => !r.ports.length).length.toLocaleString("en-US"), unit: "วงจร", dot: "bg-brand-gold" },
    { label: "อุปกรณ์", value: devices.devices.toLocaleString("en-US"), unit: "ตัว", dot: null },
    { label: "port ที่ใช้งาน", value: devices.used.toLocaleString("en-US"), unit: `จาก ${devices.ports.toLocaleString("en-US")} port`, dot: "bg-primary" },
    { label: "port ที่จองไว้", value: devices.reserved.toLocaleString("en-US"), unit: "port", dot: "bg-brand-purple" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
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

/**
 * ตารางเดียวของหน้า Bandwidth — รูปแบบเดียวกับรายการเส้นทางของ Fiber optic: 1 แถว = 1 วงจรตามสัญญา,
 * กดได้ทั้งแถว (ไปหน้ารายละเอียดวงจร) จึงไม่ใส่ลิงก์ซ้อนในแถว; จุดเดียวแสดงเฉพาะต้นทาง
 * title = ใส่หัวการ์ด (ใช้ในหน้าจุด) — หน้า /bandwidth ไม่ใส่ เหมือนหน้า Fiber
 */
export function CircuitList({ rows, filtered, title }: { rows: CircuitRow[]; filtered: boolean; title?: string }) {
  const unassigned = rows.filter((r) => r.ports.length === 0).length;
  if (!rows.length && !title) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/bandwidth").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบวงจรตามตัวกรอง" : "ยังไม่มีวงจร Bandwidth"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "วงจรมาจากรายการ Bandwidth ในสัญญา — เพิ่มได้ที่หน้าสัญญา"}</p>
      </div>
    );
  }
  return (
    <section aria-label={title ?? "รายการวงจร Bandwidth"} className={cn(card, "overflow-hidden")}>
      {title && (
        <div className="border-b border-divider px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-ink-muted">{rows.length ? `${rows.length} วงจร · ยังไม่กำหนด port ${unassigned} วงจร` : "ยังไม่มีวงจรที่เกี่ยวข้อง"}</p>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
            <span>เส้นทาง (ต้นทาง → ปลายทาง)</span>
            <span className="text-center">เขต</span>
            <span className="text-right">ขนาด</span>
            <span className="text-right">บาท/เดือน</span>
            <span>port บนอุปกรณ์</span>
            <span>สัญญา</span>
            <span />
          </div>
          <ul className="divide-y divide-divider">
            {rows.map((r) => (
              <li key={r.lineId}>
                <Link
                  href={`/bandwidth/circuits/${r.lineId}`}
                  className={`group relative flex flex-col gap-2.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
                >
                  <p className="min-w-0 pr-8 font-semibold break-words text-primary xl:pr-0">
                    {r.origin}
                    {r.destination ? (
                      <>
                        {" "}
                        <span className="font-normal text-ink-subtle">→</span> {r.destination}
                      </>
                    ) : (
                      <span className="ml-2 text-sm font-normal text-ink-muted">(จุดเดียว)</span>
                    )}
                  </p>
                  <div className={r.region ? "flex xl:justify-center" : "hidden xl:flex xl:justify-center"}>
                    {r.region ? <RegionBadge region={r.region} /> : <span className="text-sm text-ink-subtle">—</span>}
                  </div>
                  <p className="text-sm tabular-nums xl:text-right">
                    <span className="text-ink-muted xl:hidden">ขนาด </span>
                    <span className="font-semibold">{mbpsText(r)}</span>
                  </p>
                  <p className="text-sm tabular-nums xl:text-right">
                    <span className="font-semibold">{formatBaht(r.monthly)}</span>
                    <span className="text-ink-muted"> บาท/เดือน</span>
                  </p>
                  <div className="min-w-0 text-sm">
                    {r.ports.length ? (
                      <p className="break-words">{r.ports.map((p) => `${p.siteName} · ${p.deviceName} port ${p.portNo}`).join(", ")}</p>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
                        ยังไม่กำหนด port
                      </span>
                    )}
                  </div>
                  <p className="min-w-0 text-sm">
                    <span className="text-ink-muted xl:hidden">สัญญา </span>
                    <span className="font-medium">{r.contractNo}</span>
                    <span className="block truncate text-ink-muted">{r.companyName}</span>
                  </p>
                  <ChevronRight className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
            แสดง {rows.length} วงจร · ยังไม่กำหนด port {unassigned} วงจร · ขนาดและค่าบริการเป็นของระยะที่มีผลปัจจุบันในสัญญาฉบับล่าสุด
          </p>
        </>
      )}
    </section>
  );
}
