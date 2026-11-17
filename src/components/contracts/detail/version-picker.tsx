"use client";

import { Check, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { selectTrigger } from "@/components/dashboard/filters";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { RevisionType } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/billing";
import type { VersionState } from "@/lib/contracts/view";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { pill, revisionLabel } from "./bits";

export type VersionOption = {
  revisionNo: number;
  revisionType: RevisionType;
  signedDate: string | null;
  monthly: string;
  /** มูลค่าทั้งสัญญา ณ ฉบับนี้ (รวมช่วงก่อนหน้า) */
  totalValue: string | null;
  /** หลักประกันของฉบับนี้ */
  guarantee: string | null;
};
type Effective = { revisionNo: number; state: VersionState; startsOn: string | null };

/** ป้ายประเภทแบบย่อ (ในรายการ) */
const TYPE_PILL: Record<RevisionType, { label: string; cls: string }> = {
  ORIGINAL: { label: "สัญญา", cls: "bg-primary text-white" },
  AMENDMENT: { label: "ข้อตกลงแก้ไข", cls: "bg-brand-purple-tint text-primary" },
  ATTACHMENT_CHANGE: { label: "แนบท้าย", cls: "bg-brand-gold/15 text-primary" },
};

/** ประเภทย่อบนปุ่มเลือก */
const TYPE_SHORT: Record<RevisionType, string> = {
  ORIGINAL: "สัญญา",
  AMENDMENT: "ข้อตกลงแก้ไข",
  ATTACHMENT_CHANGE: "เอกสารแนบท้าย",
};

function StateBadge({ e }: { e: Effective }) {
  if (e.state === "EFFECTIVE") return <span className={cn(pill, "bg-success/10 text-success")}>มีผลอยู่</span>;
  if (e.state === "NOT_STARTED") return <span className={cn(pill, "bg-brand-gold/15 text-primary tabular-nums")}>ยังไม่มีผล · เริ่ม {formatDmyBE(e.startsOn)}</span>;
  // ENDED เกิดเฉพาะสัญญาที่ยกเลิก (สัญญาต่ออายุอัตโนมัติ)
  return <span className={cn(pill, "bg-divider text-ink-muted")}>ยกเลิกแล้ว</span>;
}

/**
 * แถบเลือกฉบับ — เลือกครั้งไหน ไฟล์และตารางบริการเปลี่ยนตาม (?rev=n)
 * แถวล่างแสดงมูลค่าสัญญาและหลักประกันของฉบับที่ดู พร้อมปุ่มจัดการฉบับนั้น (actions)
 */
export function VersionPicker({
  contractId,
  revisions,
  selected,
  effective,
  canAdd,
  guaranteeType,
  actions,
}: {
  contractId: string;
  revisions: VersionOption[];
  selected: number;
  effective: Effective;
  canAdd: boolean;
  /** ชื่อประเภทหลักประกันของสัญญา (เช่น e-LG) */
  guaranteeType: string | null;
  /** ปุ่มจัดการฉบับที่ดู (แก้ไข / ลบ) */
  actions?: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const list = [...revisions].sort((a, b) => b.revisionNo - a.revisionNo);
  const current = list.find((r) => r.revisionNo === selected) ?? list[0];
  const notEffective = selected !== effective.revisionNo;

  const go = (rev: number | null) => startTransition(() => router.replace(rev == null ? `/contracts/${contractId}` : `/contracts/${contractId}?rev=${rev}`, { scroll: false }));

  return (
    <div aria-busy={pending || undefined} className={cn("rounded-card border shadow-card", notEffective ? "border-brand-gold bg-brand-gold/10" : "border-border bg-card")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span className="text-sm text-ink-muted">ฉบับที่ดู</span>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger aria-label={`ฉบับที่ดู: ${revisionLabel(current.revisionNo)}`} className={cn(selectTrigger, "max-w-full font-semibold text-primary")}>
            <span className="truncate">
              {revisionLabel(current.revisionNo)}
              {current.revisionNo > 0 && ` · ${TYPE_SHORT[current.revisionType]}`}
            </span>
            {!notEffective && <StateBadge e={effective} />}
            <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[min(360px,calc(100vw-32px))] rounded-xl p-1.5 shadow-menu ring-border">
            {list.map((r) => {
              const on = r.revisionNo === selected;
              return (
                <DropdownMenuItem
                  key={r.revisionNo}
                  onClick={() => go(r.revisionNo)}
                  className={cn("grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2.5 py-2 text-sm", on && "bg-brand-purple-soft")}
                >
                  <span className={cn("font-semibold whitespace-nowrap", on ? "text-primary" : "text-ink")}>{revisionLabel(r.revisionNo)}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className={cn(pill, "h-5 px-2", TYPE_PILL[r.revisionType].cls)}>{TYPE_PILL[r.revisionType].label}</span>
                    {r.signedDate && <span className="text-xs text-ink-muted tabular-nums">{formatDmyBE(r.signedDate)}</span>}
                    {r.revisionNo === effective.revisionNo && effective.state === "EFFECTIVE" && <span className={cn(pill, "h-5 bg-success/10 px-2 text-success")}>มีผลอยู่</span>}
                  </span>
                  <span className="flex items-center gap-1 text-right whitespace-nowrap tabular-nums">
                    {formatBaht(r.monthly)}
                    {on ? <Check className="size-3.5 text-primary" aria-label="กำลังดู" /> : <span className="size-3.5" aria-hidden="true" />}
                  </span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        {notEffective && (
          <button type="button" onClick={() => go(null)} className={buttonVariants({ variant: "outline" })}>
            กลับไปฉบับปัจจุบัน
          </button>
        )}
        <span className="ml-auto text-sm text-ink-subtle">ทั้งหมด {list.length} ฉบับ</span>
        {canAdd && (
          <Link href={`/contracts/${contractId}/revise`} className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden="true" /> เพิ่มเอกสารการเปลี่ยนแปลง
          </Link>
        )}
      </div>
      <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-2.5", notEffective ? "border-brand-gold/40" : "border-divider")}>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-ink-muted">มูลค่าสัญญา</dt>
            <dd className="font-semibold text-primary tabular-nums">
              {current.totalValue ? formatBaht(current.totalValue) : "—"} <span className="text-xs font-normal text-ink-muted">บาท</span>
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-ink-muted">หลักประกัน{guaranteeType ? ` ${guaranteeType}` : ""}</dt>
            <dd className="font-semibold text-primary tabular-nums">
              {current.guarantee ? formatBaht(current.guarantee) : "—"} <span className="text-xs font-normal text-ink-muted">บาท</span>
            </dd>
          </div>
        </dl>
        {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
