"use client";

import { FormSelect } from "@/components/ui/form-select";
import { FileText, Loader2, PanelLeftClose, Plus, Upload, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { uploadPending } from "@/app/(app)/contracts/document-actions";
import { inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import type { DocumentKind } from "@/generated/prisma/enums";
import { guessKind } from "@/lib/contracts/attachments";
import { DOCUMENT_KIND_LABEL } from "@/lib/contracts/labels";
import type { AttachmentDraft } from "@/lib/contracts/validate";
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents/upload";
import { cn } from "@/lib/utils";
import { FilePreview } from "../file-preview";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-10 text-sm");
const label = "mb-1 block text-sm text-ink-muted";
const KINDS = Object.entries(DOCUMENT_KIND_LABEL) as [DocumentKind, string][];
const frameH = "h-[540px] xl:h-[calc(100dvh-250px)] xl:min-h-[480px]";
const UPLOAD_FAILED = "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง";

/** ตรวจฝั่ง client ก่อนส่ง (server ตรวจซ้ำ) */
function checkFile(f: File): string | null {
  if (f.size === 0) return "ไฟล์ว่างเปล่า";
  if (f.size > MAX_UPLOAD_BYTES) return "ไฟล์ใหญ่เกิน 25 MB";
  if (!Object.hasOwn(ACCEPTED_TYPES, f.type)) return "รองรับเฉพาะไฟล์ PDF, JPG, PNG";
  return null;
}

/** ป้ายบนชิป — "อื่น ๆ" ที่ระบุประเภทเองแสดงชื่อที่พิมพ์ (ตรงกับหน้ารายละเอียดสัญญาที่แสดง title แทนชื่อประเภท) */
const kindLabel = (a: AttachmentDraft) =>
  a.kind === "OTHER" && a.title.trim() ? a.title.trim() : DOCUMENT_KIND_LABEL[a.kind] + (a.kind === "ANNEX" && a.annexNo ? ` ${a.annexNo}` : "");

/** ปุ่มไอคอนซ่อนแผงไฟล์ — อยู่มุมบนขวาของแผง */
function HideButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="ซ่อนไฟล์แนบ"
      title="ซ่อนไฟล์แนบ"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <PanelLeftClose className="size-4" aria-hidden="true" />
    </button>
  );
}

/**
 * แผงไฟล์ข้างฟอร์มสัญญา — แนบได้หลายไฟล์ (สัญญา ผนวก e-LG จดหมาย …) อัปโหลดไว้ก่อน (ยังไม่สร้าง Document)
 * แล้วเปิดดูไฟล์ที่เลือกค้างไว้ขณะกรอก; ตอนบันทึก ฟอร์มส่ง key ทุกไฟล์ไปสร้าง Document ผูกกับฉบับใน transaction เดียวกัน
 * ไม่ผูกกับฟิลด์ของสัญญา เพื่อให้ตัวดึงข้อมูลอัตโนมัติใช้ร่วมได้ภายหลัง · ช่อง input ในแผงไม่มี name — ไม่ถูกส่งไปพร้อมฟอร์ม
 */
export function PdfPane({
  value,
  onChange,
  defaultKind = "CONTRACT",
  errors = {},
  onHide,
}: {
  value: AttachmentDraft[];
  onChange: (next: AttachmentDraft[]) => void;
  defaultKind?: DocumentKind;
  /** error จาก server: "attachments" (ทั้งชุด) และ "attachments.i" (รายไฟล์) */
  errors?: Record<string, string>;
  /** ซ่อนแผงไฟล์ (ไฟล์ที่แนบไว้ยังอยู่) — ฟอร์มแสดงแถบเปิดกลับแทน */
  onHide?: () => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(0);
  const [messages, setMessages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const [, startTransition] = useTransition();

  const current = value[Math.min(active, value.length - 1)] ?? null;
  const currentIndex = current ? value.indexOf(current) : -1;

  /** อัปโหลดทีละไฟล์ตามลำดับ แล้วเปิดดูไฟล์แรกที่เพิ่งเพิ่ม */
  const upload = (files: FileList | File[] | null | undefined) => {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const bad: string[] = [];
    const good = list.filter((f) => {
      const m = checkFile(f);
      if (m) bad.push(`${f.name}: ${m}`);
      return !m;
    });
    setMessages(bad);
    if (!good.length) return;
    setUploading(good.length);
    startTransition(async () => {
      let next = [...value];
      const firstNew = next.length;
      for (const f of good) {
        const fd = new FormData();
        fd.append("file", f);
        try {
          const r = await uploadPending({}, fd);
          if (r.upload) {
            const g = guessKind(f.name, next.length === 0, defaultKind);
            next = [...next, { ...r.upload, kind: g.kind, annexNo: g.annexNo, title: "" }];
            onChange(next);
          } else bad.push(`${f.name}: ${r.message ?? UPLOAD_FAILED}`);
        } catch {
          bad.push(`${f.name}: ${UPLOAD_FAILED}`);
        }
        setUploading((n) => n - 1);
      }
      setMessages([...bad]);
      if (next.length > firstNew) setActive(firstNew);
    });
  };

  const setCurrent = (patch: Partial<AttachmentDraft>) => {
    if (currentIndex < 0) return;
    onChange(value.map((a, i) => (i === currentIndex ? { ...a, ...patch } : a)));
  };

  const remove = (i: number) => {
    onChange(value.filter((_, j) => j !== i));
    if (active >= i && active > 0) setActive(active - 1);
  };

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      upload(e.dataTransfer.files);
    },
  };

  const listErrors = [errors.attachments, ...messages].filter(Boolean) as string[];
  const url = current ? `/api/uploads/${current.key}` : null;

  return (
    <section aria-label="ไฟล์สัญญาและเอกสาร" className={cn(card, "min-w-0 xl:sticky xl:top-6", over && value.length > 0 && "ring-2 ring-brand-purple")} {...(value.length ? dropProps : {})}>
      <input
        ref={inputRef}
        id={`${id}-file`}
        type="file"
        multiple
        accept={Object.keys(ACCEPTED_TYPES).join(",")}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          upload(e.target.files);
          e.target.value = "";
        }}
      />

      {value.length === 0 ? (
        <div className="p-3">
          {onHide && <HideButton onClick={onHide} />}
          <button
            type="button"
            disabled={uploading > 0}
            onClick={() => inputRef.current?.click()}
            {...dropProps}
            aria-describedby={listErrors.length ? `${id}-error` : undefined}
            className={cn(
              frameH,
              "flex w-full flex-col items-center justify-center gap-3 rounded-control border-2 border-dashed px-6 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-progress",
              over ? "border-brand-purple bg-brand-purple-soft" : "border-input bg-surface hover:border-brand-purple/40 hover:bg-brand-purple-soft",
            )}
          >
            {uploading > 0 ? <Loader2 className="size-8 animate-spin text-ink-subtle" aria-hidden="true" /> : <Upload className="size-8 text-ink-subtle" aria-hidden="true" />}
            <span className="text-base font-medium text-primary">
              {uploading > 0 ? `กำลังอัปโหลด ${uploading} ไฟล์…` : "อัปโหลดไฟล์สัญญาและเอกสารที่เกี่ยวข้อง — ไม่บังคับ"}
            </span>
            <span className="text-sm text-ink-muted">ลากไฟล์มาวาง หรือคลิกเพื่อเลือก · เลือกได้หลายไฟล์ · PDF, JPG, PNG ไฟล์ละไม่เกิน 25 MB</span>
          </button>
          {listErrors.length > 0 && (
            <ul id={`${id}-error`} role="alert" className="mt-2 space-y-0.5 text-sm text-danger">
              {listErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-3">
          {/* รายการไฟล์ — กดชื่อเพื่อเปิดดู, × เพื่อเอาออก */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink-muted">
              ไฟล์แนบ <span className="tabular-nums">({value.length})</span>
            </h2>
            <div className="flex items-center gap-1">
              <button type="button" disabled={uploading > 0} onClick={() => inputRef.current?.click()} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {uploading > 0 ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {uploading > 0 ? `กำลังอัปโหลด ${uploading} ไฟล์…` : "เพิ่มไฟล์"}
              </button>
              {onHide && <HideButton onClick={onHide} />}
            </div>
          </div>
          <ul className="flex flex-wrap gap-1.5" aria-label="ไฟล์ที่แนบ">
            {value.map((a, i) => {
              const on = i === currentIndex;
              const err = errors[`attachments.${i}`];
              return (
                <li
                  key={a.key}
                  className={cn(
                    "flex max-w-full items-center rounded-full border text-sm",
                    on ? "border-brand-gold bg-brand-gold/10 text-primary" : "border-input bg-surface text-ink",
                    err && "border-danger ring-1 ring-danger",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-pressed={on}
                    title={a.fileName}
                    className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-l-full py-1 pr-1 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="font-medium whitespace-nowrap">{kindLabel(a)}</span>
                    <span className={cn("max-w-[140px] truncate", "text-ink-muted")}>{a.fileName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    aria-label={`นำไฟล์ ${a.fileName} ออก`}
                    className={cn(
                      "mr-1 flex size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      "text-ink-muted hover:bg-danger/10 hover:text-danger",
                    )}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {listErrors.length > 0 && (
            <ul role="alert" className="space-y-0.5 text-sm text-danger">
              {listErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}

          {current && (
            <>
              <div className="grid grid-cols-2 gap-3 border-t border-divider pt-3">
                <div className={current.kind === "ANNEX" || current.kind === "OTHER" ? "" : "col-span-2"}>
                  <label htmlFor={`${id}-kind`} className={label}>
                    ประเภท
                  </label>
                  <FormSelect
                    id={`${id}-kind`}
                    value={current.kind}
                    onChange={(e) => {
                      const kind = e.target.value as DocumentKind;
                      // ชื่อประเภทที่พิมพ์เองใช้กับ "อื่น ๆ" เท่านั้น
                      setCurrent({ kind, annexNo: kind === "ANNEX" ? current.annexNo || "1" : "", title: kind === "OTHER" ? current.title : "" });
                    }}
                    className={cn(field, "pr-8")}
                  >
                    {KINDS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {v === "OTHER" ? "อื่น ๆ (ระบุเอง)" : l}
                      </option>
                    ))}
                  </FormSelect>
                </div>
                {current.kind === "ANNEX" && (
                  <div>
                    <label htmlFor={`${id}-annex`} className={label}>
                      เลขผนวก
                    </label>
                    <FormSelect id={`${id}-annex`} value={current.annexNo || "1"} onChange={(e) => setCurrent({ annexNo: e.target.value })} className={cn(field, "pr-8")}>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <option key={n} value={String(n)}>
                          {n}
                        </option>
                      ))}
                    </FormSelect>
                  </div>
                )}
                {current.kind === "OTHER" && (
                  <div>
                    <label htmlFor={`${id}-title`} className={label}>
                      ระบุประเภท
                    </label>
                    <input
                      id={`${id}-title`}
                      value={current.title}
                      onChange={(e) => setCurrent({ title: e.target.value })}
                      maxLength={200}
                      placeholder="เช่น หนังสือยืนยันการใช้บริการ"
                      className={field}
                    />
                  </div>
                )}
              </div>
              {errors[`attachments.${currentIndex}`] && (
                <p role="alert" className="text-sm text-danger">
                  {errors[`attachments.${currentIndex}`]}
                </p>
              )}

              <div className="flex items-center gap-2 text-sm text-ink-muted">
                <span className="min-w-0 flex-1 truncate" title={current.fileName}>
                  {current.fileName}
                </span>
              </div>
              <FilePreview
                key={current.key}
                url={url!}
                fileName={current.fileName}
                mimeType={current.mimeType}
                frameClass={frameH}
                missing={
                  <>
                    <span className="font-medium text-ink">ไม่พบไฟล์นี้แล้ว</span>
                    <span>กด × ที่ชื่อไฟล์ด้านบนเพื่อนำออก แล้วอัปโหลดใหม่</span>
                  </>
                }
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}
