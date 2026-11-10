import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { TruncatedName } from "@/components/customers/truncated-name";
import { NavIcon } from "@/components/shell/nav-icon";
import { formatBaht } from "@/lib/billing";
import type { ContractListItem } from "@/lib/contracts/compute";
import { formatDmyBE } from "@/lib/format";
import { DisplayStatusBadge, ServiceChip } from "./badges";

const DOC_ICON = "M7 3h7l4 4v14H7zM14 3v4h4M10 13h5M10 16.5h5";

/** "01/10/2568 – 31/12/2571"; ขาดวันใดวันหนึ่ง → "ถึง …" / "ตั้งแต่ …" */
function termLabel(start: string | null, end: string | null): string {
  if (start && end) return `${formatDmyBE(start)} – ${formatDmyBE(end)}`;
  if (end) return `ถึง ${formatDmyBE(end)}`;
  if (start) return `ตั้งแต่ ${formatDmyBE(start)}`;
  return "—";
}

const COLS =
  "xl:grid xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_80px_172px_180px_104px_20px] xl:items-center xl:gap-4";

export function ContractList({ items, total, filtered }: { items: ContractListItem[]; total: number; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={DOC_ICON} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบสัญญาตามตัวกรอง" : "ยังไม่มีข้อมูลสัญญา"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "สัญญาที่บันทึกแล้วจะแสดงที่นี่"}</p>
      </div>
    );
  }

  return (
    <section aria-label="รายการสัญญา" className="overflow-hidden rounded-card border border-border bg-card shadow-card">
      <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-sm font-medium text-ink-muted ${COLS}`}>
        <span>เลขสัญญา</span>
        <span>ประเภทบริการ</span>
        <span className="text-center">เขต</span>
        <span className="text-center">ระยะสัญญา</span>
        <span className="text-right">ค่าบริการ</span>
        <span className="text-center">สถานะ</span>
        <span />
      </div>
      <ul className="divide-y divide-divider">
        {items.map((c) => (
          <li key={c.id}>
            <Link
              href={`/contracts/${c.id}`}
              className={`group relative flex flex-col gap-2.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
            >
              <div className="min-w-0 pr-8 xl:pr-0">
                <p className="flex items-baseline gap-2 font-semibold text-primary">
                  <span className="whitespace-nowrap">{c.contractNo}</span>
                  {c.revisionNo > 0 && <span className="text-xs font-medium whitespace-nowrap text-ink-muted">แก้ไขครั้งที่ {c.revisionNo}</span>}
                </p>
                <p className="text-sm text-ink-muted">
                  <TruncatedName name={c.companyName} />
                </p>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {c.serviceTypes.length ? c.serviceTypes.map((t) => <ServiceChip key={t} type={t} />) : <span className="text-sm text-ink-subtle">ยังไม่มีรายการบริการ</span>}
              </div>
              <div className={c.regions.length ? "flex flex-wrap gap-1 xl:justify-center" : "hidden xl:flex xl:justify-center"}>
                {c.regions.length ? c.regions.map((r) => <RegionBadge key={r.code} region={r} />) : <span className="text-sm text-ink-subtle">—</span>}
              </div>
              <p className="text-sm whitespace-nowrap tabular-nums xl:text-center">
                <span className="text-ink-muted xl:hidden">ระยะสัญญา </span>
                {termLabel(c.startDate, c.endDate)}
              </p>
              <p className="text-sm whitespace-nowrap tabular-nums xl:text-right">
                <span className="text-ink-muted xl:hidden">ค่าบริการ </span>
                {c.monthlyTotal ? (
                  <>
                    <span className="font-semibold text-primary">{formatBaht(c.monthlyTotal)}</span>
                    <span className="text-ink-muted"> บาท/เดือน</span>
                  </>
                ) : (
                  <span className="text-ink-subtle">—</span>
                )}
              </p>
              <div className="flex items-center gap-2 xl:flex-col xl:gap-0.5">
                <DisplayStatusBadge status={c.displayStatus} />
                {c.displayStatus === "EXPIRING" && c.daysLeft !== null && (
                  <span className="text-xs whitespace-nowrap text-ink-muted tabular-nums">เหลือ {c.daysLeft} วัน</span>
                )}
              </div>
              <ChevronRight
                className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
        แสดง {items.length} จาก {total} ฉบับ · ค่าบริการ = ยอดต่อเดือน ณ วันนี้ของการแก้ไขครั้งล่าสุด (ไม่รวม VAT) · ใกล้หมดอายุ = เหลือ ≤ 90 วัน
      </p>
    </section>
  );
}
