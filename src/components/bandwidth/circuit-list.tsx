import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { formatBaht } from "@/lib/billing";
import type { CircuitRow } from "@/lib/bandwidth/load-circuits";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,1.1fr)_88px_minmax(0,2fr)_110px_120px_minmax(0,1.6fr)] xl:items-start xl:gap-4";
const mbpsText = (r: CircuitRow) =>
  r.mbps ? `${Number(r.mbps).toLocaleString("en-US", { maximumFractionDigits: 2 })} Mbps${(r.circuitCount ?? 1) > 1 ? ` × ${r.circuitCount}` : ""}` : "—";

/** วงจร Bandwidth ตามสัญญา (ต้นทาง–ปลายทาง / จุดเดียว) พร้อม port ที่กำหนดแล้ว — วงจรที่ยังไม่มี port มีป้ายเตือน */
export function CircuitList({ rows, filtered, title = "วงจรตามสัญญา" }: { rows: CircuitRow[]; filtered: boolean; title?: string }) {
  const unassigned = rows.filter((r) => r.ports.length === 0).length;
  return (
    <section aria-labelledby="circuits-title" className={cn(card, "overflow-hidden")}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="circuits-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-ink-muted">
          {rows.length ? `${rows.length} วงจร · ยังไม่กำหนด port ${unassigned} วงจร · จากรายการ Bandwidth ในสัญญา (ระยะที่มีผลปัจจุบัน)` : filtered ? "ไม่พบวงจรตามตัวกรอง" : "ยังไม่มีสัญญาที่มีรายการ Bandwidth"}
        </p>
      </div>
      {rows.length > 0 && (
        <>
          <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
            <span>สัญญา / คู่สัญญา</span>
            <span className="text-center">เขต</span>
            <span>ต้นทาง – ปลายทาง</span>
            <span className="text-right">ขนาด</span>
            <span className="text-right">บาท/เดือน</span>
            <span>port บนอุปกรณ์</span>
          </div>
          <ul className="divide-y divide-divider">
            {rows.map((r, i) => (
              <li key={`${r.contractId}-${i}`} className={cn("flex flex-wrap items-start gap-x-4 gap-y-1.5 px-5 py-3.5", COLS)}>
                <span className="min-w-0 basis-full xl:basis-auto">
                  <Link href={`/contracts/${r.contractId}`} className="block font-semibold break-words text-primary underline-offset-4 hover:underline">
                    {r.contractNo}
                  </Link>
                  <span className="block text-sm break-words text-ink-muted">{r.companyName}</span>
                </span>
                <span className="xl:text-center">{r.region ? <RegionBadge region={r.region} /> : <span className="text-sm text-ink-subtle">ไม่ระบุเขต</span>}</span>
                <span className="min-w-0 basis-full break-words xl:basis-auto">
                  {r.origin}
                  {r.destination ? (
                    <>
                      {" "}
                      <span className="text-ink-subtle">→</span> {r.destination}
                    </>
                  ) : (
                    <span className="ml-2 text-sm text-ink-muted">(จุดเดียว)</span>
                  )}
                </span>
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
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
