import { Pencil } from "lucide-react";
import Link from "next/link";
import { DisplayStatusBadge } from "@/components/contracts/badges";
import { RegionBadge } from "@/components/customers/badges";
import { buttonVariants } from "@/components/ui/button";
import { formatBaht } from "@/lib/billing";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { ContractDetail } from "@/lib/contracts/load-detail";
import { fmtShortTh } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { card, termLabel } from "./bits";

/** แยกตัวเลขกับหน่วยจาก fmtShortTh ("2.53 ล้านบาท" / "94,219.80 บาท") เพื่อแสดงหน่วยตัวเล็ก */
function splitShort(v: string) {
  const m = fmtShortTh(v).match(/^(.*) (ล้านบาท|บาท)$/);
  return m ? { value: m[1], unit: m[2] } : { value: fmtShortTh(v), unit: "" };
}

/** หัวสัญญา: เลขสัญญา บริษัท สถานะ เขต ระยะสัญญา + ค่าบริการปัจจุบันและหลักประกัน */
export function ContractHeader({
  c,
  sharedWith = [],
  editHref,
}: {
  c: ContractDetail;
  sharedWith?: { id: string; companyName: string }[];
  /** ลิงก์แก้ไขข้อมูลหัวสัญญา (กบท., เมื่อต้นฉบับเป็นฉบับล่าสุด) */
  editHref?: string;
}) {
  const monthly = c.monthlyTotal ? splitShort(c.monthlyTotal) : null;
  const guarantee = c.guaranteeAmount
    ? `หลักประกัน${c.guaranteeType ? ` ${GUARANTEE_TYPE_LABEL[c.guaranteeType]}` : ""} ${formatBaht(c.guaranteeAmount)} บาท`
    : "";

  return (
    <section aria-label="ข้อมูลสัญญา" className={cn(card, "flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4 sm:px-6")}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-2xl leading-tight font-bold text-primary">{c.contractNo}</p>
          {editHref && (
            <Link href={editHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Pencil aria-hidden="true" /> แก้ไข
            </Link>
          )}
        </div>
        <Link
          href={`/customers/${c.customer.id}`}
          className="text-base break-words text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring"
        >
          {c.customer.companyName}
        </Link>
        {guarantee && <p className="mt-1 text-sm break-words text-ink-muted tabular-nums">{guarantee}</p>}
        {sharedWith.length > 0 && <p className="mt-1 text-sm break-words text-ink-muted">ใช้ร่วมกับ: {sharedWith.map((s) => s.companyName).join(", ")}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <DisplayStatusBadge status={c.displayStatus} />
          {c.regions.map((r) => (
            <RegionBadge key={r.code} region={r} />
          ))}
          <span className="text-sm text-ink-muted tabular-nums">
            {termLabel(c.startDate, c.endDate, "ไม่ระบุระยะสัญญา")}
            {c.autoRenewYears > 0 && ` · ต่ออายุครั้งละ ${c.autoRenewYears} ปี`}
          </span>
        </div>
      </div>
      <div className="sm:text-right">
        <p className="text-sm text-ink-muted">ค่าบริการปัจจุบัน</p>
        {monthly ? (
          <p className="text-2xl leading-tight font-bold text-primary tabular-nums">
            {monthly.value}{" "}
            <span className="text-sm font-normal whitespace-nowrap text-ink-muted">
              {monthly.unit}/เดือน <span className="text-xs text-ink-subtle">(ไม่รวม VAT)</span>
            </span>
          </p>
        ) : (
          <p className="text-2xl leading-tight font-bold text-ink-subtle">—</p>
        )}
      </div>
    </section>
  );
}
