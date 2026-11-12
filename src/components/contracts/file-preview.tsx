"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** ระดับซูม (%) ของตัวอย่างไฟล์ — null = พอดีความกว้าง */
const ZOOMS = [50, 75, 100, 125, 150, 200, 300];
const zoomBtn =
  "inline-flex size-9 items-center justify-center rounded-control text-ink outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40";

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
  const [zoom, setZoom] = useState<number | null>(null);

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
  const isImage = !!mimeType?.startsWith("image/");
  // จาก "พอดีความกว้าง": ซูมเข้าเริ่มที่ 125% ซูมออกเริ่มที่ 75%
  const step = (dir: 1 | -1) =>
    setZoom((z) => {
      if (z == null) return dir > 0 ? 125 : 75;
      const next = dir > 0 ? ZOOMS.find((v) => v > z) : [...ZOOMS].reverse().find((v) => v < z);
      return next ?? z;
    });
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="ซูมตัวอย่างไฟล์" className="flex items-center justify-end gap-1 text-sm">
        <button type="button" onClick={() => step(-1)} disabled={zoom === ZOOMS[0]} aria-label="ซูมออก" title="ซูมออก" className={zoomBtn}>
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <span aria-live="polite" className="min-w-16 text-center text-ink-muted tabular-nums">
          {zoom == null ? "พอดีกว้าง" : `${zoom}%`}
        </span>
        <button type="button" onClick={() => step(1)} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="ซูมเข้า" title="ซูมเข้า" className={zoomBtn}>
          <Plus aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(null)}
          disabled={zoom == null}
          className="inline-flex min-h-9 items-center rounded-control px-2 font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
        >
          พอดีกว้าง
        </button>
      </div>
      {isImage ? (
        <div className={cn(frameClass, "overflow-auto rounded-control border border-input bg-surface")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ไฟล์ผ่าน route ที่ตรวจสิทธิ์ ไม่ใช้ next/image optimizer */}
          <img src={url} alt={fileName} className={cn("mx-auto", zoom == null && "max-w-full")} style={zoom == null ? undefined : { width: `${zoom}%`, maxWidth: "none" }} />
        </div>
      ) : (
        // เปลี่ยนซูมของ PDF ต้องโหลดกรอบใหม่ (ตัวอ่าน PDF ของเบราว์เซอร์อ่านค่าซูมจาก #zoom ตอนเปิดเท่านั้น)
        <iframe key={zoom ?? "fit"} src={`${url}#${zoom == null ? "view=FitH" : `zoom=${zoom}`}`} title={fileName} className={cn(frameClass, "w-full rounded-control border border-input bg-surface")} />
      )}
    </div>
  );
}
