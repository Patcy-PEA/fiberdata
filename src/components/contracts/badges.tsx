import type { ServiceType } from "@/generated/prisma/enums";
import type { DisplayStatus } from "@/lib/contracts/compute";
import { DISPLAY_STATUS_LABEL, SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import { cn } from "@/lib/utils";

const pill = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

const STATUS_TONE: Record<DisplayStatus, { chip: string; dot: string }> = {
  ACTIVE: { chip: "bg-success/10 text-success", dot: "bg-success" },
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

/** สีอ่อนประจำประเภทบริการ (พื้น + ขอบ) สำหรับปุ่มเลือกหมวด */
export const SERVICE_TINT: Record<ServiceType, string> = {
  DARK_FIBER: "border-svc-df/25 bg-svc-df/10 hover:bg-svc-df/20",
  SUBMARINE: "border-svc-sub/25 bg-svc-sub/10 hover:bg-svc-sub/20",
  OPGW: "border-svc-opgw/25 bg-svc-opgw/10 hover:bg-svc-opgw/20",
  WAVELENGTH: "border-svc-wl/25 bg-svc-wl/10 hover:bg-svc-wl/20",
  BANDWIDTH: "border-svc-bw/40 bg-svc-bw/15 hover:bg-svc-bw/25",
  SITE: "border-svc-site/30 bg-svc-site/15 hover:bg-svc-site/25",
  CONDUIT: "border-svc-duct/60 bg-svc-duct/25 hover:bg-svc-duct/40",
};
