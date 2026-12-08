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

/** สีประจำประเภทบริการ (พาสเทล) — ใช้ชุดเดียวกันทั้งรายการ/ตัวกรอง/หน้าสัญญา/ใบเสนอ; Fiber = เหลือง ตรงกับกราฟ Dashboard */
export const SERVICE_DOT: Record<ServiceType, string> = {
  DARK_FIBER: "bg-pastel-yellow-bar",
  SUBMARINE: "bg-pastel-blue-bar",
  OPGW: "bg-pastel-orange-bar",
  WAVELENGTH: "bg-pastel-teal-bar",
  BANDWIDTH: "bg-pastel-pink-bar",
  SITE: "bg-pastel-purple-bar",
  CONDUIT: "bg-pastel-green-bar",
};

export function ServiceChip({ type }: { type: ServiceType }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[type])} />
      {SERVICE_TYPE_LABEL[type]}
    </span>
  );
}

/** สีอ่อนประจำประเภทบริการ (พื้น + ขอบ) สำหรับปุ่มเลือกหมวดและกล่องในหน้าดูใบเสนอ */
export const SERVICE_TINT: Record<ServiceType, string> = {
  DARK_FIBER: "border-pastel-yellow-bar/60 bg-pastel-yellow hover:bg-pastel-yellow-bar/40",
  SUBMARINE: "border-pastel-blue-bar/60 bg-pastel-blue hover:bg-pastel-blue-bar/40",
  OPGW: "border-pastel-orange-bar/60 bg-pastel-orange hover:bg-pastel-orange-bar/40",
  WAVELENGTH: "border-pastel-teal-bar/60 bg-pastel-teal hover:bg-pastel-teal-bar/40",
  BANDWIDTH: "border-pastel-pink-bar/60 bg-pastel-pink hover:bg-pastel-pink-bar/40",
  SITE: "border-pastel-purple-bar/60 bg-pastel-purple hover:bg-pastel-purple-bar/40",
  CONDUIT: "border-pastel-green-bar/60 bg-pastel-green hover:bg-pastel-green-bar/40",
};
