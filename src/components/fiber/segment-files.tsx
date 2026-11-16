"use client";

import { Eye, Paperclip, Pencil, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import {
  attachSegmentFile,
  deleteSegmentFile,
  type FormState,
  updateSegmentFile,
} from "@/app/(app)/fiber/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import {
  Field,
  fieldProps,
  FormMessage,
  inputCls,
} from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { SegmentFile } from "@/lib/fiber/load";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCEPT, docUrl, FILE_HINT, FileThumb, formatSize } from "./file-bits";
import { FilePreviewModal } from "./file-preview-modal";
import { keepValues, panelBody, panelFooter, SidePanel } from "./side-panel";

/** ไฟล์เอกสาร/รูปที่เกี่ยวข้องกับเส้นทาง — ทุกคนเปิดดูได้, แนบ/ลบได้เฉพาะ กบท. */
/** ปุ่มไอคอนท้ายแถวไฟล์ (ดู / แก้ไข / ลบ) ขนาดเดียวกัน */
const iconBtn =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring";

export function SegmentFiles({
  segmentId,
  route,
  files,
  canEdit,
}: {
  segmentId: string;
  route: string;
  files: SegmentFile[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SegmentFile | null>(null);
  const [viewing, setViewing] = useState<SegmentFile | null>(null);

  return (
    <section
      aria-labelledby="files-title"
      className="rounded-card border border-border bg-card shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div>
          <h2 id="files-title" className="text-lg font-semibold">
            ไฟล์แนบ
          </h2>
          <p className="text-sm text-ink-muted">
            {files.length
              ? `${files.length} ไฟล์ · เอกสารและรูปที่เกี่ยวข้อง`
              : "เอกสารและรูปที่เกี่ยวข้องกับเส้นทาง"}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={buttonVariants({ variant: "outline" })}
          >
            <Paperclip aria-hidden="true" /> แนบไฟล์
          </button>
        )}
      </div>

      {files.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">
          ยังไม่มีไฟล์แนบ{canEdit ? " — กด “แนบไฟล์”" : ""}
        </p>
      ) : (
        <ul className="divide-y divide-divider">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-5 py-3">
              <a
                href={docUrl(f.id)}
                target="_blank"
                rel="noopener"
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileThumb id={f.id} mimeType={f.mimeType} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words text-primary group-hover:underline">
                    {f.title ?? f.fileName}
                  </span>
                  <span className="block truncate text-sm text-ink-muted">
                    {[
                      f.title ? f.fileName : null,
                      formatSize(f.sizeBytes),
                      formatDateTimeBE(f.uploadedAt),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </a>
              <div className="-mr-2.5 flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => setViewing(f)}
                  aria-haspopup="dialog"
                  aria-label={`ดูไฟล์ ${f.title ?? f.fileName}`}
                  title="ดูไฟล์"
                  className={iconBtn}
                >
                  <Eye className="size-4" aria-hidden="true" />
                </button>
                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing(f)}
                      aria-label={`แก้ไขไฟล์ ${f.title ?? f.fileName}`}
                      title="แก้ไขคำอธิบาย"
                      className={iconBtn}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <ConfirmDelete
                      action={deleteSegmentFile.bind(null, segmentId, f.id)}
                      title="ลบไฟล์แนบ?"
                      description={`ลบ ${f.title ?? f.fileName} ออกจากเส้นทางนี้ — ประวัติการลบจะถูกบันทึกไว้`}
                      triggerLabel={`ลบไฟล์ ${f.title ?? f.fileName}`}
                      triggerClassName={iconBtn}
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
            meta: [
              formatSize(viewing.sizeBytes),
              formatDateTimeBE(viewing.uploadedAt),
            ]
              .filter(Boolean)
              .join(" · "),
          }
        }
        url={docUrl}
        onClose={() => setViewing(null)}
      />

      {canEdit && (
        <>
          <SidePanel
            open={open}
            onClose={() => setOpen(false)}
            eyebrow={route}
            title="แนบไฟล์"
          >
            {open && (
              <AttachForm segmentId={segmentId} onDone={() => setOpen(false)} />
            )}
          </SidePanel>
          <SidePanel
            open={editing !== null}
            onClose={() => setEditing(null)}
            eyebrow={route}
            title="แก้ไขคำอธิบายไฟล์"
          >
            {editing && (
              <EditForm
                key={editing.id}
                segmentId={segmentId}
                file={editing}
                onDone={() => setEditing(null)}
              />
            )}
          </SidePanel>
        </>
      )}
    </section>
  );
}

function EditForm({
  segmentId,
  file,
  onDone,
}: {
  segmentId: string;
  file: SegmentFile;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateSegmentFile.bind(null, segmentId, file.id),
    {},
  );
  const [title, setTitle] = useState(file.title ?? "");
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form
      onSubmit={keepValues(formAction)}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm break-words text-ink-muted">
          ไฟล์: {file.fileName} · แก้ได้เฉพาะคำอธิบาย ไฟล์เดิมไม่เปลี่ยน
        </p>
        <Field
          id="title"
          label="คำอธิบาย"
          hint="เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ"
          error={e.title}
        >
          <input
            {...fieldProps(
              "title",
              e.title,
              "เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ",
            )}
            value={title}
            onChange={(x) => setTitle(x.target.value)}
            maxLength={200}
            className={cn(inputCls, "h-11")}
          />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          ยกเลิก
        </SheetClose>
        <button
          type="submit"
          disabled={pending}
          className={buttonVariants({ size: "lg" })}
        >
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}

function AttachForm({
  segmentId,
  onDone,
}: {
  segmentId: string;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    async (prev, fd) => {
      try {
        return await attachSegmentFile(segmentId, prev, fd);
      } catch {
        return { message: "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
      }
    },
    {},
  );
  const [title, setTitle] = useState("");
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form
      onSubmit={keepValues(formAction)}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="file" label="ไฟล์" required hint={FILE_HINT} error={e.file}>
          <input
            {...fieldProps("file", e.file, FILE_HINT)}
            type="file"
            accept={ACCEPT}
            required
            className={cn(
              inputCls,
              "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary",
            )}
          />
        </Field>
        <Field
          id="title"
          label="คำอธิบาย"
          hint="เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ"
          error={e.title}
        >
          <input
            {...fieldProps(
              "title",
              e.title,
              "เช่น แบบแนวสาย, รูปจุดต่อ, หนังสืออนุมัติ",
            )}
            value={title}
            onChange={(x) => setTitle(x.target.value)}
            maxLength={200}
            className={cn(inputCls, "h-11")}
          />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          ยกเลิก
        </SheetClose>
        <button
          type="submit"
          disabled={pending}
          className={buttonVariants({ size: "lg" })}
        >
          {pending ? "กำลังอัปโหลด…" : "แนบไฟล์"}
        </button>
      </div>
    </form>
  );
}
