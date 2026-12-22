import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { navItem } from "@/components/shell/nav";
import { StatCards } from "@/components/shell/stat-cards";
import { NavIcon } from "@/components/shell/nav-icon";
import type { RouteRow } from "@/lib/bandwidth/load-routes";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2.4fr)_72px_96px_88px_minmax(0,1.6fr)_20px] xl:items-center xl:gap-6";

/** ยอดรวมหน้า Bandwidth: เส้นทางทั้งหมด / port ที่ใช้งาน / เขตที่เส้นทางเยอะที่สุด / อุปกรณ์ทั้งหมด */
export function RouteTotals({ rows, devices }: { rows: RouteRow[]; devices: { devices: number; ports: number; used: number } }) {
  const n = (v: number) => v.toLocaleString("en-US");
  const byRegion = new Map<string, { region: NonNullable<RouteRow["region"]>; count: number }>();
  for (const r of rows) {
    if (!r.region) continue;
    const e = byRegion.get(r.region.code) ?? { region: r.region, count: 0 };
    e.count += 1;
    byRegion.set(r.region.code, e);
  }
  // เสมอกัน → เขตเลขน้อยกว่า
  const top = [...byRegion.values()].sort((a, b) => b.count - a.count || a.region.index - b.region.index)[0];
  const stats = [
    { label: "เส้นทางทั้งหมด", value: n(rows.length), unit: "เส้นทาง" },
    { label: "port ที่ใช้งาน", value: n(devices.used), unit: `จาก ${n(devices.ports)} port` },
    { label: "เขตที่เส้นทางเยอะที่สุด", value: top?.region.code ?? "—", unit: top ? `${n(top.count)} เส้นทาง` : "" },
    { label: "อุปกรณ์ทั้งหมด", value: n(devices.devices), unit: "ตัว" },
  ];
  return <StatCards stats={stats} />;
}

/**
 * ตารางเดียวของหน้า Bandwidth — รูปแบบเดียวกับรายการเส้นทางของ Fiber optic/ท่อร้อยสาย: 1 แถว = 1 เส้นทางในทะเบียน,
 * กดได้ทั้งแถว (ไปหน้ารายละเอียดเส้นทาง) จึงไม่ใส่ลิงก์ซ้อนในแถว; จุดเดียวแสดงเฉพาะต้นทาง
 */
export function RouteList({ rows, filtered, title }: { rows: RouteRow[]; filtered: boolean; title?: string }) {
  const noPort = rows.filter((r) => !r.portsUsed).length;
  if (!rows.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/bandwidth").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบเส้นทางตามตัวกรอง" : "ยังไม่มีเส้นทาง Bandwidth"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "กด “เพิ่มเส้นทาง” หรือเพิ่มรายการ Bandwidth ในสัญญา ระบบจะสร้างเส้นทางให้"}</p>
      </div>
    );
  }
  return (
    <section aria-label={title ?? "รายการเส้นทาง Bandwidth"} className={cn(card, "overflow-hidden")}>
      {title && (
        <div className="border-b border-divider px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
      )}
      <div className={`hidden border-b border-divider bg-[color-mix(in_oklch,var(--color-ink),white_95%)] px-5 py-3 text-[15px] font-medium text-ink-muted ${COLS}`}>
        <span>เส้นทาง (ต้นทาง → ปลายทาง)</span>
        <span className="text-center">เขต</span>
        <span className="text-right">port ที่ใช้</span>
        <span className="text-right">อุปกรณ์</span>
        <span className="xl:pl-8">สัญญา</span>
        <span />
      </div>
      <ul className="divide-y divide-divider">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={`/bandwidth/routes/${r.id}`}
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
                <span className="text-ink-muted xl:hidden">port ที่ใช้ </span>
                {r.portsUsed ? (
                  <span className="font-semibold">{r.portsUsed.toLocaleString("en-US")}</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-ink-muted">
                    <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
                    ยังไม่มี
                  </span>
                )}
              </p>
              <p className="text-sm tabular-nums xl:text-right">
                <span className="text-ink-muted xl:hidden">อุปกรณ์ </span>
                {r.sitesLinked ? <span className="font-semibold">{r.devices.toLocaleString("en-US")}</span> : <span className="text-ink-subtle" title="ยังไม่ผูกสถานที่">—</span>}
              </p>
              <p className="min-w-0 text-sm xl:pl-8">
                <span className="text-ink-muted xl:hidden">สัญญา </span>
                {r.contracts.length ? (
                  <>
                    <span className="font-medium">
                      {r.contracts.length} ฉบับ · {r.contracts[0].contractNo}
                    </span>
                    <span className="block truncate text-ink-muted">{r.contracts[0].companyName}</span>
                  </>
                ) : (
                  <span className="text-ink-muted">ยังไม่มีสัญญา</span>
                )}
              </p>
              <ChevronRight className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
        แสดง {rows.length} เส้นทาง · ยังไม่มี port {noPort} เส้นทาง · สัญญา = สัญญาที่ไม่ยกเลิกซึ่งฉบับล่าสุดใช้เส้นทางนี้
      </p>
    </section>
  );
}
