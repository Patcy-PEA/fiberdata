"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * แสดงไฟล์ (PDF ใน iframe / รูปภาพ) หลังตรวจว่าไฟล์ยังอยู่ (HEAD) — ไม่พบ → ข้อความแทนกรอบที่ขึ้น JSON ดิบ
 * ใช้ทั้งหน้ารายละเอียดสัญญา (/api/documents/…) และแผงไฟล์ในฟอร์ม (/api/uploads/…)
 */
export function FilePreview({
  url,
  fileName,
  mimeType,
  frameClass,
  missing = "ไม่พบไฟล์ — อาจถูกย้ายหรือลบ",
}: {
  url: string;
  fileName: string;
  mimeType: string | null;
  /** ความสูงของกรอบ */
  frameClass: string;
  missing?: ReactNode;
}) {
  const [check, setCheck] = useState<{ url: string; ok: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(url, { method: "HEAD" })
      .then((r) => alive && setCheck({ url, ok: r.ok }))
      .catch(() => alive && setCheck({ url, ok: false }));
    return () => {
      alive = false;
    };
  }, [url]);

  const status = check?.url === url ? (check.ok ? "ok" : "missing") : "checking";
  if (status === "checking") return <div className={cn(frameClass, "animate-pulse rounded-control bg-brand-purple-soft")} aria-busy="true" aria-label="กำลังโหลดไฟล์" />;
  if (status === "missing")
    return (
      <div role="alert" className={cn(frameClass, "flex flex-col items-center justify-center gap-1 rounded-control border border-dashed border-input px-6 text-center text-sm text-ink-muted")}>
        {missing}
      </div>
    );
  if (mimeType?.startsWith("image/"))
    return (
      <div className={cn(frameClass, "overflow-auto rounded-control border border-input bg-surface")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ไฟล์ผ่าน route ที่ตรวจสิทธิ์ ไม่ใช้ next/image optimizer */}
        <img src={url} alt={fileName} className="mx-auto max-w-full" />
      </div>
    );
  return <iframe src={`${url}#view=FitH`} title={fileName} className={cn(frameClass, "w-full rounded-control border border-input bg-surface")} />;
}
