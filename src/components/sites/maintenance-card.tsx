"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { type FormState, updateMaintenance } from "@/app/(app)/sites/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { formatDateTimeBE } from "@/lib/format";
import type { SiteFile } from "@/lib/sites/load";
import { MAX_NOTE } from "@/lib/sites/validate";
import { cn } from "@/lib/utils";
import { SiteFiles } from "./site-files";

const NOTE_HINT = "เช่น รอบการตรวจ เงื่อนไขการเข้าพื้นที่ ผู้ประสานงานของเขต";

export function MaintenanceCard({
  siteId,
  siteName,
  note,
  updatedAt,
  updatedBy,
  files,
  canEdit,
}: {
  siteId: string;
  siteName: string;
  note: string | null;
  updatedAt: Date | null;
  updatedBy: string | null;
  files: SiteFile[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="maint-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div>
          <h2 id="maint-title" className="text-lg font-semibold">
            การบำรุงรักษา
          </h2>
          <p className="text-sm text-ink-muted">รายละเอียดเบื้องต้นและเอกสารการบำรุงรักษา</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline" })}>
            <Pencil aria-hidden="true" /> แก้ไขรายละเอียด
          </button>
        )}
      </div>
      <div className="px-5 py-4 sm:px-6">
        {note ? <p className="text-base leading-relaxed break-words whitespace-pre-line">{note}</p> : <p className="text-sm text-ink-muted">ยังไม่มีรายละเอียดการบำรุงรักษา{canEdit ? " — กด “แก้ไขรายละเอียด”" : ""}</p>}
        {updatedAt && (
          <p className="mt-3 text-sm text-ink-subtle">
            แก้ไขล่าสุด {formatDateTimeBE(updatedAt)}
            {updatedBy && ` โดย ${updatedBy}`}
          </p>
        )}
      </div>
      <div className="border-t border-divider px-5 py-3">
        <h3 className="text-sm font-semibold">
          เอกสารการบำรุงรักษา {files.length > 0 && <span className="font-normal text-ink-muted">· {files.length} ไฟล์</span>}
        </h3>
      </div>
      <SiteFiles siteId={siteId} assetId={null} files={files} canEdit={canEdit} eyebrow={siteName} attachLabel="แนบเอกสารการบำรุงรักษา" emptyText="ยังไม่มีเอกสาร" pad="px-5" className="border-t border-divider" />

      {canEdit && (
        <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={siteName} title="รายละเอียดการบำรุงรักษา">
          {open && <NoteForm siteId={siteId} note={note} onDone={() => setOpen(false)} />}
        </SidePanel>
      )}
    </section>
  );
}

function NoteForm({ siteId, note, onDone }: { siteId: string; note: string | null; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(updateMaintenance.bind(null, siteId), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="maintenanceNote" label="รายละเอียดเบื้องต้น" hint={NOTE_HINT} error={e.maintenanceNote}>
          <textarea
            {...fieldProps("maintenanceNote", e.maintenanceNote, NOTE_HINT)}
            defaultValue={note ?? ""}
            rows={10}
            maxLength={MAX_NOTE}
            className={cn(inputCls, "min-h-56 py-2.5 leading-relaxed")}
          />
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
