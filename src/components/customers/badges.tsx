import { regionBg } from "@/components/dashboard/tone";
import type { ContractStatus, CustomerStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { CONTRACT_STATUS_LABEL, STATUS_LABEL } from "@/lib/customers/labels";
import { cn } from "@/lib/utils";

const pill = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return (
    <span className={cn(pill, status === "ACTIVE" ? "bg-success/10 text-success" : "bg-divider text-ink-muted")}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", status === "ACTIVE" ? "bg-success" : "bg-ink-subtle")} />
      {STATUS_LABEL[status]}
    </span>
  );
}

const CONTRACT_TONE: Record<ContractStatus, string> = {
  ACTIVE: "bg-success/10 text-success",
  EXPIRED: "bg-divider text-ink-muted",
  CANCELLED: "bg-danger/10 text-danger",
};

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  return <span className={cn(pill, CONTRACT_TONE[status])}>{CONTRACT_STATUS_LABEL[status]}</span>;
}

/** ป้ายเขต — สีประจำเขต ตัวอักษรขาว (DESIGN.md) */
export function RegionBadge({ region }: { region: RegionRef }) {
  return (
    <span title={`${region.code} ${region.office}`} className={cn(pill, "text-white", regionBg(region.index))}>
      {region.code}
    </span>
  );
}

export function GroupChip({ label }: { label: string }) {
  return <span className={cn(pill, "bg-brand-purple-tint text-primary")}>{label}</span>;
}
