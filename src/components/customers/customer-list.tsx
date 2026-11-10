import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { NavIcon } from "@/components/shell/nav-icon";
import type { CustomerListItem } from "@/lib/customers/compute";
import { GROUP_LABEL } from "@/lib/customers/labels";
import { formatTaxId } from "@/lib/customers/validate";
import { fmtBaht } from "@/lib/dashboard/format";
import { CustomerStatusBadge, GroupChip, RegionBadge } from "./badges";
import { TruncatedName } from "./truncated-name";

const USERS_ICON =
  "M9 4.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M17 6.4a2.6 2.6 0 1 0 0 5.2M15.5 14.2c2.6.3 4.5 2.2 4.5 5.3";

const COLS = "xl:grid xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,.9fr)_72px_176px_100px_20px] xl:items-center xl:gap-4";

export function CustomerList({ items, total, filtered }: { items: CustomerListItem[]; total: number; filtered: boolean }) {
  if (!items.length) {
    return (
      <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={USERS_ICON} size={22} />
        </div>
        <p className="mb-1 text-[17px] font-semibold">{filtered ? "ไม่พบลูกค้าตามตัวกรอง" : "ยังไม่มีข้อมูลลูกค้า"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "เพิ่มลูกค้ารายแรกด้วยปุ่ม “เพิ่มลูกค้า”"}</p>
      </div>
    );
  }

  return (
    <section aria-label="รายการลูกค้า" className="overflow-hidden rounded-card border border-border bg-card shadow-card">
      <div className={`hidden border-b border-divider bg-brand-purple-soft px-5 py-3 text-[13px] font-medium text-ink-muted ${COLS}`}>
        <span>บริษัท</span>
        {/* หัวคอลัมน์กึ่งกลาง ข้อมูลในแถวกึ่งกลางตาม — ยกเว้นบริษัทชิดซ้าย (ชื่อยาว + บรรทัดรอง) */}
        <span className="text-center">กลุ่มลูกค้า</span>
        <span className="text-center">เขต</span>
        <span className="text-center">สัญญา</span>
        <span className="text-center">ค่าบริการ</span>
        <span className="text-center">สถานะ</span>
        <span />
      </div>
      <ul className="divide-y divide-divider">
        {items.map((c) => (
          <li key={c.id}>
            <Link
              href={`/customers/${c.id}`}
              className={`group relative flex flex-col gap-2.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
            >
              <div className="min-w-0 pr-8 xl:pr-0">
                <p className="font-semibold text-primary">
                  <TruncatedName name={c.companyName} />
                </p>
                <p className="mt-0.5 text-[13px] text-ink-muted">
                  {c.taxId ? `เลขผู้เสียภาษี ${formatTaxId(c.taxId)}` : "ยังไม่ระบุเลขผู้เสียภาษี"}
                  <span className="text-ink-subtle"> · ผู้ประสานงาน {c.contactCount} คน</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 xl:block xl:text-center">
                {c.customerGroup ? <GroupChip label={GROUP_LABEL[c.customerGroup]} /> : <span className="text-sm text-ink-subtle">ไม่ระบุกลุ่ม</span>}
                <span className="xl:hidden">
                  <CustomerStatusBadge status={c.status} />
                </span>
              </div>
              <div className={c.regions.length ? "flex flex-wrap gap-1 xl:justify-center" : "hidden xl:flex xl:justify-center"}>
                {c.regions.length ? c.regions.map((r) => <RegionBadge key={r.code} region={r} />) : <span className="text-sm text-ink-subtle">—</span>}
              </div>
              <p className="text-sm tabular-nums xl:text-center">
                <span className="text-ink-muted xl:hidden">สัญญา </span>
                <span className="font-semibold">{c.activeContractCount}</span>
                {c.contractCount > c.activeContractCount && <span className="text-ink-muted"> / {c.contractCount}</span>}
                <span className="text-ink-muted"> ฉบับ</span>
              </p>
              <p className="text-sm whitespace-nowrap tabular-nums xl:text-center">
                <span className="text-ink-muted xl:hidden">ค่าบริการ </span>
                <span className="font-semibold whitespace-nowrap text-primary">{fmtBaht(c.monthlyTotal)}</span>
                <span className="text-ink-muted">/เดือน</span>
              </p>
              <span className="hidden xl:block xl:text-center">
                <CustomerStatusBadge status={c.status} />
              </span>
              <ChevronRight
                className="absolute top-4 right-4 size-5 text-ink-subtle transition-transform group-hover:translate-x-0.5 xl:static"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      <p className="border-t border-divider px-5 py-3 text-[13px] text-ink-muted">
        แสดง {items.length} จาก {total} ราย · ค่าบริการ = ยอดต่อเดือน ณ วันนี้ของสัญญาที่ใช้งาน (ไม่รวม VAT)
      </p>
    </section>
  );
}
