import type { ServiceType } from "@/generated/prisma/enums";
import type { DisplayStatus } from "@/lib/contracts/compute";
import { DISPLAY_STATUS_LABEL, SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import { cn } from "@/lib/utils";

const pill = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

const STATUS_TONE: Record<DisplayStatus, { chip: string; dot: string }> = {
  ACTIVE: { chip: "bg-success/10 text-success", dot: "bg-success" },
  // ทองเป็นสีเน้น — ตัวอักษรใช้ primary เพื่อคอนทราสต์ ≥ 4.5:1
  EXPIRING: { chip: "bg-brand-gold/15 text-primary", dot: "bg-brand-gold" },
  EXPIRED: { chip: "bg-divider text-ink-muted", dot: "bg-ink-subtle" },
  CANCELLED: { chip: "bg-danger/10 text-danger", dot: "bg-danger" },
};

export function DisplayStatusBadge({ status }: { status: DisplayStatus }) {
  const t = STATUS_TONE[status];
  return (
    <span className={cn(pill, t.chip)}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", t.dot)} />
      {DISPLAY_STATUS_LABEL[status]}
    </span>
  );
}

/** จุดสีตามกลุ่มบริการ (DESIGN.md service colors): Fiber = primary, Bandwidth = ทอง, สถานที่, ท่อ */
export const SERVICE_DOT: Record<ServiceType, string> = {
  DARK_FIBER: "bg-svc-df",
  SUBMARINE: "bg-svc-sub",
  OPGW: "bg-svc-opgw",
  WAVELENGTH: "bg-svc-wl",
  BANDWIDTH: "bg-svc-bw",
  SITE: "bg-svc-site",
  CONDUIT: "bg-svc-duct",
};

export function ServiceChip({ type }: { type: ServiceType }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[type])} />
      {SERVICE_TYPE_LABEL[type]}
    </span>
  );
}
