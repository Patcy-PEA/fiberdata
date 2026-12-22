"use client";

import { Eye, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/(app)/fiber/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { SegmentFile } from "@/lib/fiber/load";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCEPT, docUrl, FILE_HINT, fileActions, fileIconBtn, FileThumb, formatSize } from "./file-bits";
import { FilePreviewModal } from "./file-preview-modal";
import { keepValues, panelBody, panelFooter, SidePanel } from "./side-panel";

/**
 * ไฟล์เอกสาร/รูปที่เกี่ยวข้องกับเส้นทาง/จุด — ทุกคนเปิดดูได้, แนบ/แก้/ลบเฉพาะผู้มีสิทธิ์ (canEdit)
 * ใช้ร่วมกับหน้า Fiber และท่อร้อยสาย: ส่ง server action ที่ผูกกับรายการนั้นมาทางพร็อพ
 */
export type FileActions = {
  attach: (prev: FormState, fd: FormData) => Promise<FormState>;
  update: (documentId: string, prev: FormState, fd: FormData) => Promise<FormState>;
  remove: (documentId: string) => Promise<FormState>;
};

export function SegmentFiles({ route, files, canEdit, actions, subject = "เส้นทาง", compact = false, multiple = false }: { route: string; files: SegmentFile[]; canEdit: boolean; actions: FileActions; subject?: string; /** ในแผงรายละเอียด — ไม่ใส่กรอบการ์ด หัวข้อเล็ก */ compact?: boolean; /** เลือกหลายไฟล์พร้อมกัน (ไม่มีช่องคำอธิบายตอนแนบ — แก้ทีหลังได้) */ multiple?: boolean }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SegmentFile | null>(null);
  const [viewing, setViewing] = useState<SegmentFile | null>(null);

  return (
    <section aria-labelledby="files-title" className={cn(!compact && "rounded-card border border-border bg-card shadow-card")}>
      <div className={cn("flex flex-wrap items-center justify-between gap-3", compact ? "pb-2" : "border-b border-divider px-5 py-4")}>
        <div>
          {compact ? (
            <h2 id="files-title" className="text-sm font-medium text-ink-muted">
              ไฟล์แนบ{files.length > 0 && <span className="tabular-nums"> · {files.length} ไฟล์</span>}
            </h2>
          ) : (
            <h2 id="files-title" className="text-lg font-semibold">
              ไฟล์แนบ
            </h2>
          )}
          {!compact && <p className="text-sm text-ink-muted">{files.length ? `${files.length} ไฟล์ · เอกสารและรูปที่เกี่ยวข้อง` : `เอกสารและรูปที่เกี่ยวข้องกับ${subject}`}</p>}
        </div>
        {canEdit && (
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline", size: compact ? "sm" : "default" })}>
            <Paperclip aria-hidden="true" /> แนบไฟล์
          </button>
        )}
      </div>

      {files.length === 0 ? (
        <p className={cn("text-sm text-ink-muted", compact ? "py-2" : "px-5 py-8 text-center")}>ยังไม่มีไฟล์แนบ{canEdit ? " — กด “แนบไฟล์”" : ""}</p>
      ) : (
        <ul className="divide-y divide-divider">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-5 py-3">
              <a href={docUrl(f.id)} target="_blank" rel="noopener" className="group flex min-w-0 flex-1 items-center gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <FileThumb id={f.id} mimeType={f.mimeType} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words text-primary group-hover:underline">{f.title ?? f.fileName}</span>
                  <span className="block truncate text-sm text-ink-muted">{[f.title ? f.fileName : null, formatSize(f.sizeBytes), formatDateTimeBE(f.uploadedAt)].filter(Boolean).join(" · ")}</span>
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
                      action={actions.remove.bind(null, f.id)}
                      title="ลบไฟล์แนบ?"
                      description={`ลบ ${f.title ?? f.fileName} ออกจาก${subject}นี้ — ประวัติการลบจะถูกบันทึกไว้`}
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

      <FilePreviewModal
        file={
          viewing && {
            ...viewing,
            meta: [formatSize(viewing.sizeBytes), formatDateTimeBE(viewing.uploadedAt)].filter(Boolean).join(" · "),
          }
        }
        url={docUrl}
        onClose={() => setViewing(null)}
      />

      {canEdit && (
        <>
          <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={route} title="แนบไฟล์">
            {open && <AttachForm multiple={multiple} attach={actions.attach} onDone={() => setOpen(false)} />}
          </SidePanel>
          <SidePanel open={editing !== null} onClose={() => setEditing(null)} eyebrow={route} title="แก้ไขคำอธิบายไฟล์">
            {editing && <EditForm key={editing.id} update={actions.update} file={editing} onDone={() => setEditing(null)} />}
          </SidePanel>
        </>
      )}
    </section>
  );
}

function EditForm({ update, file, onDone }: { update: FileActions["update"]; file: SegmentFile; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(update.bind(null, file.id), {});
  const [title, setTitle] = useState(file.title ?? "");
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm break-words text-ink-muted">ไฟล์: {file.fileName} · แก้ได้เฉพาะคำอธิบาย ไฟล์เดิมไม่เปลี่ยน</p>
        <Field id="title" label="คำอธิบาย" hint="เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ" error={e.title}>
          <input {...fieldProps("title", e.title, "เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ")} value={title} onChange={(x) => setTitle(x.target.value)} maxLength={200} className={cn(inputCls, "h-11")} />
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

function AttachForm({ attach, onDone, multiple }: { attach: FileActions["attach"]; onDone: () => void; multiple: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    try {
      return await attach(prev, fd);
    } catch {
      return { message: "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
  }, {});
  const [title, setTitle] = useState("");
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="file" label={multiple ? "ไฟล์ (เลือกได้หลายไฟล์)" : "ไฟล์"} required hint={FILE_HINT} error={e.file}>
          <input
            {...fieldProps("file", e.file, FILE_HINT)}
            type="file"
            accept={ACCEPT}
            required
            multiple={multiple}
            className={cn(inputCls, "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary")}
          />
        </Field>
        {!multiple && (<Field id="title" label="คำอธิบาย" hint="เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ" error={e.title}>
          <input {...fieldProps("title", e.title, "เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ")} value={title} onChange={(x) => setTitle(x.target.value)} maxLength={200} className={cn(inputCls, "h-11")} />
        </Field>)}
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
