"use client";

import { FileText, Maximize2, Upload, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { uploadPending } from "@/app/(app)/contracts/document-actions";
import { inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import type { DocumentKind } from "@/generated/prisma/enums";
import { DOCUMENT_KIND_LABEL } from "@/lib/contracts/labels";
import type { AttachmentDraft } from "@/lib/contracts/validate";
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents/upload";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-10 text-sm");
const label = "mb-1 block text-sm text-ink-muted";
const KINDS = Object.entries(DOCUMENT_KIND_LABEL) as [DocumentKind, string][];
const frameH = "h-[480px] xl:h-[calc(100dvh-220px)] xl:min-h-[480px]";
const UPLOAD_FAILED = "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง";

/** ตรวจฝั่ง client ก่อนส่ง (server ตรวจซ้ำ) */
function checkFile(f: File): string | null {
  if (f.size === 0) return "ไฟล์ว่างเปล่า";
  if (f.size > MAX_UPLOAD_BYTES) return "ไฟล์ใหญ่เกิน 25 MB";
  if (!Object.hasOwn(ACCEPTED_TYPES, f.type)) return "รองรับเฉพาะไฟล์ PDF, JPG, PNG";
  return null;
}

/**
 * แผงไฟล์ข้างฟอร์มสัญญา — อัปโหลดไฟล์ไว้ก่อน (ยังไม่สร้าง Document) แล้วเปิดดูค้างไว้ขณะกรอก
 * ตอนบันทึก ฟอร์มส่ง key ไปสร้าง Document ผูกกับฉบับใน transaction เดียวกัน
 * ไม่ผูกกับฟิลด์ของสัญญา เพื่อให้ตัวดึงข้อมูลอัตโนมัติใช้ร่วมได้ภายหลัง
 * ช่อง input ในแผงนี้ไม่มี name — ไม่ถูกส่งไปพร้อมฟอร์มสัญญา
 */
export function PdfPane({
  value,
  onChange,
  defaultKind = "CONTRACT",
  error,
}: {
  value: AttachmentDraft | null;
  onChange: (next: AttachmentDraft | null) => void;
  defaultKind?: DocumentKind;
  error?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [pending, startTransition] = useTransition();

  const upload = (file: File | undefined) => {
    if (!file) return;
    const bad = checkFile(file);
    setMessage(bad);
    if (bad) return;
    const fd = new FormData();
    fd.append("file", file);
    startTransition(async () => {
      let r: Awaited<ReturnType<typeof uploadPending>>;
      try {
        r = await uploadPending({}, fd);
      } catch {
        setMessage(UPLOAD_FAILED);
        return;
      }
      if (!r.upload) {
        setMessage(r.message ?? UPLOAD_FAILED);
        return;
      }
      // เปลี่ยนไฟล์ → คงประเภท/ชื่อเรื่องที่เลือกไว้
      onChange({ ...r.upload, kind: value?.kind ?? defaultKind, annexNo: value?.annexNo || "1", title: value?.title ?? "" });
    });
  };

  const set = (patch: Partial<AttachmentDraft>) => value && onChange({ ...value, ...patch });
  const url = value ? `/api/uploads/${value.key}` : null;
  const shownError = message ?? error;

  const picker = (
    <input
      ref={inputRef}
      id={`${id}-file`}
      type="file"
      accept={Object.keys(ACCEPTED_TYPES).join(",")}
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        upload(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  return (
    <section aria-label="ไฟล์สัญญา" className={cn(card, "min-w-0 xl:sticky xl:top-6")}>
      {picker}
      {!value ? (
        <div className="p-3">
          <button
            type="button"
            disabled={pending}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              upload(e.dataTransfer.files?.[0]);
            }}
            aria-describedby={shownError ? `${id}-error` : undefined}
            className={cn(
              frameH,
              "flex w-full flex-col items-center justify-center gap-3 rounded-control border-2 border-dashed px-6 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-progress",
              over ? "border-brand-purple bg-brand-purple-soft" : "border-input bg-surface hover:border-brand-purple/40 hover:bg-brand-purple-soft",
            )}
          >
            <Upload className="size-8 text-ink-subtle" aria-hidden="true" />
            <span className="text-base font-medium text-primary">
              {pending ? "กำลังอัปโหลด…" : "อัปโหลดไฟล์สัญญา (PDF) เพื่อเปิดดูขณะกรอก — ไม่บังคับ"}
            </span>
            <span className="text-sm text-ink-muted">ลากไฟล์มาวาง หรือคลิกเพื่อเลือก · PDF, JPG, PNG ไม่เกิน 25 MB</span>
          </button>
          {shownError && (
            <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-danger">
              {shownError}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="flex min-w-0 flex-1 basis-full items-center gap-1.5 text-sm text-ink-muted sm:basis-0">
              <FileText className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate" title={value.fileName}>
                {value.fileName}
              </span>
            </p>
            <a href={url!} target="_blank" rel="noopener" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Maximize2 aria-hidden="true" /> เปิดเต็มจอ
            </a>
            <button type="button" disabled={pending} onClick={() => inputRef.current?.click()} className={buttonVariants({ variant: "outline", size: "sm" })}>
              {pending ? "กำลังอัปโหลด…" : "เปลี่ยนไฟล์"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setMessage(null);
                onChange(null);
              }}
              aria-label="ไม่แนบไฟล์นี้"
              title="ไม่แนบไฟล์นี้"
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <X aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
            <div className={value.kind === "ANNEX" ? "" : "col-span-2 sm:col-span-2"}>
              <label htmlFor={`${id}-kind`} className={label}>
                ประเภท
              </label>
              <select id={`${id}-kind`} value={value.kind} onChange={(e) => set({ kind: e.target.value as DocumentKind })} className={cn(field, "pr-8")}>
                {KINDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            {value.kind === "ANNEX" && (
              <div>
                <label htmlFor={`${id}-annex`} className={label}>
                  เลขผนวก
                </label>
                <select id={`${id}-annex`} value={value.annexNo || "1"} onChange={(e) => set({ annexNo: e.target.value })} className={cn(field, "pr-8")}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor={`${id}-title`} className={label}>
                ชื่อเรื่อง <span className="text-ink-subtle">(ไม่บังคับ)</span>
              </label>
              <input id={`${id}-title`} value={value.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} className={field} />
            </div>
          </div>
          {shownError && (
            <p role="alert" className="text-sm text-danger">
              {shownError}
            </p>
          )}

          {value.mimeType.startsWith("image/") ? (
            <div className={cn(frameH, "overflow-auto rounded-control border border-input bg-surface")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- ไฟล์ผ่าน route ที่ตรวจสิทธิ์ ไม่ใช้ next/image optimizer */}
              <img src={url!} alt={value.fileName} className="mx-auto max-w-full" />
            </div>
          ) : (
            <iframe key={value.key} src={`${url}#view=FitH`} title={value.fileName} className={cn(frameH, "w-full rounded-control border border-input bg-surface")} />
          )}
        </div>
      )}
    </section>
  );
}
