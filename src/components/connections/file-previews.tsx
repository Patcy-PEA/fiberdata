import { ExternalLink } from "lucide-react";
import { docUrl, formatSize } from "@/components/fiber/file-bits";
import type { SegmentFile } from "@/lib/fiber/load";
import { formatDateTimeBE } from "@/lib/format";

/** ตัวอย่างไฟล์ที่บริษัทกรอกมา — PDF แสดงในหน้า, รูปแสดงเต็ม, ชนิดอื่นมีลิงก์เปิด; เป็น "เอกสารหลัก" ของใบที่เริ่มจากไฟล์ */
export function FilePreviews({ files }: { files: SegmentFile[] }) {
  return (
    <div className="flex flex-col gap-5">
      {files.map((f) => (
        <section key={f.id} aria-label={f.title ?? f.fileName} className="overflow-hidden rounded-2xl border border-divider bg-surface">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-divider px-5 py-3">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[15px] font-semibold text-primary">{f.title ?? f.fileName}</h3>
              <p className="text-sm text-ink-muted">
                {[f.title ? f.fileName : null, formatSize(f.sizeBytes), formatDateTimeBE(f.uploadedAt)].filter(Boolean).join(" · ")}
              </p>
            </div>
            <a href={docUrl(f.id)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted">
              <ExternalLink className="size-4" aria-hidden="true" /> เปิดเต็มจอ
            </a>
          </header>
          {f.mimeType === "application/pdf" ? (
            <iframe src={docUrl(f.id)} title={f.fileName} className="h-[75vh] min-h-[480px] w-full bg-muted" />
          ) : f.mimeType?.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- ไฟล์ผ่าน route ของระบบ ไม่ใช้ next/image optimizer
            <img src={docUrl(f.id)} alt={f.title ?? f.fileName} className="mx-auto max-h-[75vh] w-auto max-w-full bg-muted object-contain" />
          ) : null}
        </section>
      ))}
    </div>
  );
}
