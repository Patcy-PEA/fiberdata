import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import type { CircuitRow } from "@/lib/bandwidth/load-circuits";
import { formatBaht } from "@/lib/billing";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2.2fr)_88px_100px_120px_minmax(0,1.6fr)_minmax(0,1.5fr)] xl:items-start xl:gap-4";
const mbpsText = (r: CircuitRow) =>
  r.mbps ? `${Number(r.mbps).toLocaleString("en-US", { maximumFractionDigits: 2 })} Mbps${(r.circuitCount ?? 1) > 1 ? ` × ${r.circuitCount}` : ""}` : "—";

/** ยอดรวมหน้า Bandwidth: วงจรตามสัญญา / ยังไม่กำหนด port / อุปกรณ์ / port ที่ใช้ */
export function CircuitTotals({ rows, devices }: { rows: CircuitRow[]; devices: { devices: number; ports: number; used: number } }) {
  const stats = [
    { label: "วงจรตามสัญญา", value: rows.length.toLocaleString("en-US"), unit: "วงจร", dot: "bg-svc-bw" },
    { label: "ยังไม่กำหนด port", value: rows.filter((r) => !r.ports.length).length.toLocaleString("en-US"), unit: "วงจร", dot: "bg-brand-gold" },
    { label: "อุปกรณ์", value: devices.devices.toLocaleString("en-US"), unit: "ตัว", dot: null },
    { label: "port ที่ใช้งาน", value: devices.used.toLocaleString("en-US"), unit: `จาก ${devices.ports.toLocaleString("en-US")} port`, dot: "bg-primary" },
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

/**
 * ตารางเดียวของหน้า Bandwidth (แบบเดียวกับรายการเส้นทางของ Fiber optic): 1 แถว = 1 วงจรตามสัญญา
 * จุดเดียวแสดงเฉพาะต้นทาง; ชื่อวงจรลิงก์ไปหน้าจุด (สถานที่) เมื่อจับคู่ได้ — วงจรที่ยังไม่มี port มีป้ายเตือน
 */
export function CircuitList({ rows, filtered, title = "วงจร Bandwidth ตามสัญญา", linkRoutes = true }: { rows: CircuitRow[]; filtered: boolean; title?: string; linkRoutes?: boolean }) {
  const unassigned = rows.filter((r) => r.ports.length === 0).length;
  return (
    <section aria-labelledby="circuits-title" className={cn(card, "overflow-hidden")}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="circuits-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-ink-muted">
          {rows.length ? `${rows.length} วงจร · ยังไม่กำหนด port ${unassigned} วงจร · ระยะที่มีผลปัจจุบันของสัญญาฉบับล่าสุด` : filtered ? "ไม่พบวงจรตามตัวกรอง" : "ยังไม่มีสัญญาที่มีรายการ Bandwidth"}
        </p>
      </div>
      {rows.length > 0 && (
        <>
          <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
            <span>เส้นทาง (ต้นทาง → ปลายทาง)</span>
            <span className="text-center">เขต</span>
            <span className="text-right">ขนาด</span>
            <span className="text-right">บาท/เดือน</span>
            <span>port บนอุปกรณ์</span>
            <span>สัญญา</span>
          </div>
          <ul className="divide-y divide-divider">
            {rows.map((r, i) => {
              const route = (
                <>
                  {r.origin}
                  {r.destination ? (
                    <>
                      {" "}
                      <span className="font-normal text-ink-subtle">→</span> {r.destination}
                    </>
                  ) : (
                    <span className="ml-2 text-sm font-normal text-ink-muted">(จุดเดียว)</span>
                  )}
                </>
              );
              return (
                <li key={`${r.contractId}-${i}`} className={cn("flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3.5", COLS)}>
                  <span className="min-w-0 basis-full font-semibold break-words xl:basis-auto">
                    {linkRoutes && r.pointId ? (
                      <Link href={`/bandwidth/${r.pointId}`} className="text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                        {route}
                      </Link>
                    ) : (
                      route
                    )}
                  </span>
                  <span className="xl:text-center">{r.region ? <RegionBadge region={r.region} /> : <span className="text-sm text-ink-subtle">—</span>}</span>
                  <span className="text-sm tabular-nums xl:text-right xl:text-base">{mbpsText(r)}</span>
                  <span className="text-sm tabular-nums xl:text-right xl:text-base">
                    {formatBaht(r.monthly)}
                    <span className="text-ink-muted xl:hidden"> บาท/เดือน</span>
                  </span>
                  <span className="min-w-0 basis-full xl:basis-auto">
                    {r.ports.length ? (
                      <span className="flex flex-col gap-0.5 text-sm">
                        {r.ports.map((p) => (
                          <Link key={`${p.deviceId}-${p.portNo}`} href={`/bandwidth/devices/${p.deviceId}`} className="w-fit break-words text-primary underline-offset-4 hover:underline">
                            {p.siteName} · {p.deviceName} port {p.portNo}
                          </Link>
                        ))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
                        <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
                        ยังไม่กำหนด port
                      </span>
                    )}
                  </span>
                  <p className="min-w-0 text-sm">
                    <span className="text-ink-muted xl:hidden">สัญญา </span>
                    <Link href={`/contracts/${r.contractId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {r.contractNo}
                    </Link>
                    <span className="block truncate text-ink-muted">{r.companyName}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
