"use client";

import { Eye, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { attachSiteFiles, deleteSiteFile, type FormState, updateSiteFile } from "@/app/(app)/sites/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ACCEPT, docUrl, FILE_HINT, fileActions, fileIconBtn, FileThumb, formatSize } from "@/components/fiber/file-bits";
import { FilePreviewModal } from "@/components/fiber/file-preview-modal";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { formatDateTimeBE } from "@/lib/format";
import type { SiteFile } from "@/lib/sites/load";
import { cn } from "@/lib/utils";

const TITLE_HINT = "เช่น ใบส่งมอบ, รูปหลังติดตั้ง, รายงานตรวจสภาพ";
export const MULTI_HINT = `${FILE_HINT} · เลือกได้หลายไฟล์`;
export const fileInputCls = cn(
  inputCls,
  "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary",
);

const meta = (f: SiteFile) => [f.title ? f.fileName : null, formatSize(f.sizeBytes), formatDateTimeBE(f.uploadedAt)].filter(Boolean).join(" · ");

/**
 * รายการไฟล์ของสถานที่ (เอกสารการบำรุงรักษา หรือไฟล์ของทรัพย์สิน 1 รายการ) — ทุกคนเปิดดูได้
 * แนบ/แก้คำอธิบาย/ลบ ได้เมื่อ canEdit (กบท. และ กบข./กดส.)
 */
export function SiteFiles({
  siteId,
  assetId,
  files,
  canEdit,
  eyebrow,
  attachLabel = "แนบไฟล์",
  emptyText = "ยังไม่มีไฟล์แนบ",
  className,
  pad = "px-4",
}: {
  siteId: string;
  /** null = เอกสารการบำรุงรักษา */
  assetId: string | null;
  files: SiteFile[];
  canEdit: boolean;
  /** ข้อความเหนือหัวแผง เช่น ชื่อสถานที่ / ชื่อทรัพย์สิน */
  eyebrow: string;
  attachLabel?: string;
  emptyText?: string;
  className?: string;
  /** ระยะซ้ายขวาของแถว ให้ตรงกับการ์ดที่ใส่ */
  pad?: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SiteFile | null>(null);
  const [viewing, setViewing] = useState<SiteFile | null>(null);

  return (
    <div className={className}>
      {files.length === 0 ? (
        <p className={cn(pad, "py-4 text-sm text-ink-muted")}>{emptyText}</p>
      ) : (
        <ul className="divide-y divide-divider">
          {files.map((f) => (
            <li key={f.id} className={cn(pad, "flex items-center gap-3 py-2.5")}>
              <a href={docUrl(f.id)} target="_blank" rel="noopener" className="group flex min-w-0 flex-1 items-center gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <FileThumb id={f.id} mimeType={f.mimeType} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words text-primary group-hover:underline">{f.title ?? f.fileName}</span>
                  <span className="block truncate text-sm text-ink-muted">{meta(f)}</span>
                </span>
              </a>
              <div className={fileActions}>
                <button type="button" onClick={() => setViewing(f)} aria-haspopup="dialog" aria-label={`ดูไฟล์ ${f.title ?? f.fileName}`} title="ดูไฟล์" className={fileIconBtn}>
                  <Eye className="size-4" aria-hidden="true" />
                </button>
                {canEdit && (
                  <>
                    <button type="button" onClick={() => setEditing(f)} aria-label={`แก้ไขไฟล์ ${f.title ?? f.fileName}`} title="แก้ไขคำอธิบาย" className={fileIconBtn}>
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <ConfirmDelete
                      action={deleteSiteFile.bind(null, siteId, f.id)}
                      title="ลบไฟล์แนบ?"
                      description={`ลบ ${f.title ?? f.fileName} — ประวัติการลบจะถูกบันทึกไว้`}
                      triggerLabel={`ลบไฟล์ ${f.title ?? f.fileName}`}
                      triggerClassName={fileIconBtn}
                      trigger={<Trash2 className="size-4" aria-hidden="true" />}
                    />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className={cn(pad, "border-t border-divider py-2.5")}>
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline" })}>
            <Paperclip aria-hidden="true" /> {attachLabel}
          </button>
        </div>
      )}

      <FilePreviewModal file={viewing && { ...viewing, meta: meta(viewing) }} url={docUrl} onClose={() => setViewing(null)} />

      {canEdit && (
        <>
          <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={eyebrow} title={attachLabel}>
            {open && <AttachForm siteId={siteId} assetId={assetId} onDone={() => setOpen(false)} />}
          </SidePanel>
          <SidePanel open={editing !== null} onClose={() => setEditing(null)} eyebrow={eyebrow} title="แก้ไขคำอธิบายไฟล์">
            {editing && <EditForm key={editing.id} siteId={siteId} file={editing} onDone={() => setEditing(null)} />}
          </SidePanel>
        </>
      )}
    </div>
  );
}

function EditForm({ siteId, file, onDone }: { siteId: string; file: SiteFile; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(updateSiteFile.bind(null, siteId, file.id), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm break-words text-ink-muted">ไฟล์: {file.fileName} · แก้ได้เฉพาะคำอธิบาย ไฟล์เดิมไม่เปลี่ยน</p>
        <Field id="title" label="คำอธิบาย" hint={TITLE_HINT} error={e.title}>
          <input {...fieldProps("title", e.title, TITLE_HINT)} defaultValue={file.title ?? ""} maxLength={200} className={cn(inputCls, "h-11")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}

function AttachForm({ siteId, assetId, onDone }: { siteId: string; assetId: string | null; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    try {
      return await attachSiteFiles(siteId, assetId, prev, fd);
    } catch {
      return { message: "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
  }, {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="files" label="ไฟล์" required hint={MULTI_HINT} error={e.files}>
          <input {...fieldProps("files", e.files, MULTI_HINT)} type="file" multiple accept={ACCEPT} required className={fileInputCls} />
        </Field>
        <Field id="title" label="คำอธิบาย" hint={`${TITLE_HINT} — ใช้กับทุกไฟล์ที่เลือก`} error={e.title}>
          <input {...fieldProps("title", e.title, TITLE_HINT)} maxLength={200} className={cn(inputCls, "h-11")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังอัปโหลด…" : "แนบไฟล์"}
        </button>
      </div>
    </form>
  );
}
