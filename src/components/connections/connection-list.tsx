import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { ServiceChip } from "@/components/contracts/badges";
import { TruncatedName } from "@/components/customers/truncated-name";
import { formatDmyBE } from "@/lib/format";
import type { ConnectionRow } from "@/lib/connections/load";
import { StatusBadge } from "./status-badge";

const COLS = "lg:grid lg:grid-cols-[minmax(0,1.3fr)_96px_minmax(0,1.3fr)_minmax(0,1.2fr)_108px_108px_150px_16px] lg:items-center lg:gap-3";
const d = (iso: string | null) => (iso ? formatDmyBE(iso.slice(0, 10)) : "—");

export function ConnectionList({ items }: { items: ConnectionRow[] }) {
  if (!items.length)
    return (
      <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
        <p className="mb-1 text-lg font-semibold">ยังไม่มีใบยืนยันการเชื่อมต่อ</p>
        <p className="text-sm text-ink-muted">กดส. บันทึกผลตรวจสอบหน้างานที่นี่ แล้วส่งให้ กบท. ทำใบเสนอต่อ</p>
      </div>
    );
  return (
    <section aria-label="รายการใบยืนยันการเชื่อมต่อ" className="overflow-hidden rounded-card border border-border bg-card shadow-card">
      <div className={`hidden border-b border-divider bg-[color-mix(in_oklch,var(--color-ink),white_95%)] px-5 py-3 text-[15px] font-medium text-ink-muted ${COLS}`}>
        <span>บริษัท</span>
        <span>ประเภท</span>
        <span>พื้นที่ (เขต · จังหวัด · สถานที่)</span>
        <span>รายการใช้บริการ</span>
        <span>วันที่เข้าพื้นที่</span>
        <span>วันที่จัดทำ</span>
        <span>สถานะ</span>
        <span />
      </div>
      <ul className="divide-y divide-divider">
        {items.map((c) => (
          <li key={c.id}>
            <Link
              href={`/connections/${c.id}`}
              className={`group relative flex flex-col gap-1.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
            >
              <div className="min-w-0 pr-8 lg:pr-0">
                <p className="font-semibold text-primary">
                  <TruncatedName name={c.companyName} />
                </p>
                {c.repName && <p className="truncate text-sm text-ink-muted">ผู้แทน {c.repName}</p>}
              </div>
              <p className="text-sm">
                <span className={c.source === "FILE" ? "inline-flex h-6 items-center rounded-full bg-brand-purple-soft px-2.5 text-xs font-medium text-primary" : "inline-flex h-6 items-center rounded-full bg-ink/5 px-2.5 text-xs font-medium text-ink-muted"}>
                  {c.source === "FILE" ? "แนบไฟล์" : "กรอกในระบบ"}
                </span>
              </p>
              <p className="min-w-0 text-sm">
                {c.regionCode} · {c.provinceName || "—"}
                {c.siteName && <span className="block truncate text-ink-muted">{c.siteName}</span>}
              </p>
              <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                {c.services.length ? c.services.map((t) => <ServiceChip key={t} type={t} />) : <span className="text-sm text-ink-muted">ยังไม่มีรายการ</span>}
              </div>
              <p className="text-sm tabular-nums">{d(c.visitDate)}</p>
              <p className="text-sm tabular-nums">{d(c.preparedDate)}</p>
              <div>
                <StatusBadge status={c.status} />
              </div>
              <ChevronRight className="absolute top-1/2 right-4 size-4 -translate-y-1/2 text-ink-subtle lg:static lg:translate-y-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
