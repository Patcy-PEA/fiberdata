import { FileText } from "lucide-react";
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents/upload";
import { cn } from "@/lib/utils";

export const ACCEPT = Object.keys(ACCEPTED_TYPES).join(",");
export const MAX_MB = MAX_UPLOAD_BYTES / 1024 / 1024;
export const FILE_HINT = `PDF, JPG, PNG ไม่เกิน ${MAX_MB} MB`;

/** ไฟล์ของเอกสารในระบบ — เปิดดูในแท็บใหม่ (?download = ดาวน์โหลด) */
export const docUrl = (id: string) => `/api/documents/${id}`;

export function formatSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** กลุ่มปุ่มไอคอนท้ายแถวไฟล์ (ดู / แก้ไข / ลบ) — ชิดขวา อยู่ติดกัน ใช้เหมือนกันทุกรายการไฟล์ */
export const fileActions = "-mr-2.5 flex shrink-0 items-center";
export const fileIconBtn =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring";

/** รูปย่อของไฟล์รูป / ไอคอนเอกสารของไฟล์อื่น */
export function FileThumb({ id, mimeType, className }: { id: string; mimeType: string | null; className?: string }) {
  if (mimeType?.startsWith("image/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- ไฟล์ผ่าน route ของระบบ ไม่ใช้ next/image optimizer
      <img src={docUrl(id)} alt="" loading="lazy" className={cn("size-11 shrink-0 rounded-control border border-border bg-surface object-cover", className)} />
    );
  }
  return (
    <span aria-hidden="true" className={cn("flex size-11 shrink-0 items-center justify-center rounded-control bg-brand-purple-tint text-primary", className)}>
      <FileText className="size-5" />
    </span>
  );
}
