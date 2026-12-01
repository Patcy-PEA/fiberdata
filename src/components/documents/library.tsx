"use client";

import { Download, Eye, FileText, Pencil, Search, Trash2, Upload } from "lucide-react";
import { useActionState, useEffect, useMemo, useState } from "react";
import { deleteLibraryDoc, renameLibraryDoc, uploadLibraryDoc, type FormState } from "@/app/(app)/documents/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ACCEPT, docUrl, FILE_HINT, fileIconBtn, formatSize } from "@/components/fiber/file-bits";
import { FilePreviewModal } from "@/components/fiber/file-preview-modal";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { LibraryDoc } from "@/lib/documents/library";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const fileInputCls = cn(
  inputCls,
  "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary",
);
const SEARCH_FROM = 6; // มีเอกสารน้อย ไม่ต้องมีช่องค้นหา

const ext = (d: LibraryDoc) => (d.mimeType === "application/pdf" ? "PDF" : d.mimeType === "image/png" ? "PNG" : d.mimeType?.startsWith("image/") ? "JPG" : "FILE");
const meta = (d: LibraryDoc) => [formatSize(d.sizeBytes), `อัปโหลด ${formatDateTimeBE(d.uploadedAt)}`].filter(Boolean).join(" · ");

/** รายการเอกสารกลาง — ทุกคนดู/ดาวน์โหลดได้; อัปโหลด/เปลี่ยนชื่อ/ลบ เฉพาะ กบท. (canManage) และ action ตรวจสิทธิ์ซ้ำฝั่งเซิร์ฟเวอร์ */
export function LibraryView({ docs, canManage }: { docs: LibraryDoc[]; canManage: boolean }) {
  const [q, setQ] = useState("");
  const [uploading, setUploading] = useState(false);
  const [renaming, setRenaming] = useState<LibraryDoc | null>(null);
  const [viewing, setViewing] = useState<LibraryDoc | null>(null);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? docs.filter((d) => `${d.title} ${d.fileName}`.toLowerCase().includes(k)) : docs;
  }, [docs, q]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {docs.length >= SEARCH_FROM && (
          <div className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาชื่อเอกสาร"
              aria-label="ค้นหาเอกสาร"
              className={cn(inputCls, "h-11 pl-10")}
            />
          </div>
        )}
        <p className="text-sm text-ink-muted tabular-nums sm:ml-auto">{docs.length} เอกสาร</p>
        {canManage && (
          <button type="button" onClick={() => setUploading(true)} className={buttonVariants({ size: "lg" })}>
            <Upload aria-hidden="true" /> อัปโหลดเอกสาร
          </button>
        )}
      </div>

      {docs.length === 0 ? (
        <div className={cn(card, "flex flex-col items-center gap-2 px-6 py-14 text-center")}>
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-card bg-brand-purple-tint text-primary">
            <FileText className="size-7" />
          </span>
          <p className="text-lg font-semibold text-primary">ยังไม่มีเอกสาร</p>
          <p className="text-ink-muted">{canManage ? "กด “อัปโหลดเอกสาร” เพื่อเพิ่มเอกสารให้ทุกคนดาวน์โหลด" : "เมื่อ กบท. อัปโหลดเอกสาร จะแสดงที่นี่"}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className={cn(card, "px-6 py-10 text-center text-ink-muted")}>ไม่พบเอกสารที่ตรงกับ “{q}”</p>
      ) : (
        <ul className={cn(card, "divide-y divide-divider overflow-hidden")}>
          {shown.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
              <span aria-hidden="true" className="flex size-12 shrink-0 flex-col items-center justify-center rounded-control bg-brand-purple-tint text-primary">
                <FileText className="size-5" />
                <span className="text-[10px] leading-none font-semibold">{ext(d)}</span>
              </span>
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold break-words text-primary">{d.title}</p>
                <p className="mt-0.5 text-sm break-words text-ink-muted">{d.fileName}</p>
                <p className="text-sm text-ink-subtle">{meta(d)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => setViewing(d)} aria-haspopup="dialog" aria-label={`ดูเอกสาร ${d.title}`} title="ดูตัวอย่าง" className={cn(fileIconBtn, "size-11")}>
                  <Eye className="size-[18px]" aria-hidden="true" />
                </button>
                {canManage && (
                  <>
                    <button type="button" onClick={() => setRenaming(d)} aria-label={`เปลี่ยนชื่อ ${d.title}`} title="เปลี่ยนชื่อ" className={cn(fileIconBtn, "size-11")}>
                      <Pencil className="size-[18px]" aria-hidden="true" />
                    </button>
                    <ConfirmDelete
                      action={deleteLibraryDoc.bind(null, d.id)}
                      title="ลบเอกสาร?"
                      description={`ลบ “${d.title}” ออกจากคลังเอกสาร — ประวัติการลบจะถูกบันทึกไว้`}
                      triggerLabel={`ลบเอกสาร ${d.title}`}
                      triggerClassName={cn(fileIconBtn, "size-11")}
                      trigger={<Trash2 className="size-[18px]" aria-hidden="true" />}
                    />
                  </>
                )}
                <a href={`${docUrl(d.id)}?download`} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "ml-1")}>
                  <Download aria-hidden="true" /> ดาวน์โหลด
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      <FilePreviewModal file={viewing && { ...viewing, meta: meta(viewing) }} url={docUrl} onClose={() => setViewing(null)} />

      {canManage && (
        <>
          <SidePanel open={uploading} onClose={() => setUploading(false)} eyebrow="เอกสาร" title="อัปโหลดเอกสาร">
            {uploading && <UploadForm onDone={() => setUploading(false)} />}
          </SidePanel>
          <SidePanel open={renaming !== null} onClose={() => setRenaming(null)} eyebrow="เอกสาร" title="เปลี่ยนชื่อเอกสาร">
            {renaming && <RenameForm key={renaming.id} doc={renaming} onDone={() => setRenaming(null)} />}
          </SidePanel>
        </>
      )}
    </div>
  );
}

function Footer({ pending, label, pendingLabel }: { pending: boolean; label: string; pendingLabel: string }) {
  return (
    <div className={panelFooter}>
      <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
      <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
        {pending ? pendingLabel : label}
      </button>
    </div>
  );
}

function useDone(state: FormState, onDone: () => void) {
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    try {
      return await uploadLibraryDoc(prev, fd);
    } catch {
      return { message: "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
  }, {});
  const e = state.errors ?? {};
  useDone(state, onDone);
  const hint = "เว้นว่างไว้ = ใช้ชื่อไฟล์";

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="file" label="ไฟล์" required hint={FILE_HINT} error={e.file}>
          <input {...fieldProps("file", e.file, FILE_HINT)} type="file" accept={ACCEPT} required className={fileInputCls} />
        </Field>
        <Field id="title" label="ชื่อเอกสาร" hint={hint} error={e.title}>
          <input {...fieldProps("title", e.title, hint)} maxLength={200} defaultValue={state.values?.title} className={cn(inputCls, "h-11")} />
        </Field>
      </div>
      <Footer pending={pending} label="อัปโหลด" pendingLabel="กำลังอัปโหลด…" />
    </form>
  );
}

function RenameForm({ doc, onDone }: { doc: LibraryDoc; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(renameLibraryDoc.bind(null, doc.id), {});
  const e = state.errors ?? {};
  useDone(state, onDone);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm break-words text-ink-muted">ไฟล์: {doc.fileName} · เปลี่ยนเฉพาะชื่อที่แสดง ตัวไฟล์ไม่เปลี่ยน</p>
        <Field id="title" label="ชื่อเอกสาร" required error={e.title}>
          <input {...fieldProps("title", e.title)} required maxLength={200} defaultValue={doc.title} className={cn(inputCls, "h-11")} />
        </Field>
      </div>
      <Footer pending={pending} label="บันทึก" pendingLabel="กำลังบันทึก…" />
    </form>
  );
}
