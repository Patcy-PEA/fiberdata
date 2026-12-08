"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { attachDocument, type DocFormState } from "@/app/(app)/contracts/document-actions";
import { inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { DocumentKind } from "@/generated/prisma/enums";
import { DOCUMENT_KIND_LABEL } from "@/lib/contracts/labels";
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from "@/lib/documents/upload";
import { cn } from "@/lib/utils";

const field = cn(inputCls, "h-10 text-sm");
const label = "mb-1 block text-sm text-ink-muted";
const KINDS = Object.entries(DOCUMENT_KIND_LABEL) as [DocumentKind, string][];

/** ปุ่ม "+ อัปโหลด" — ฟอร์มแนบไฟล์กับสัญญา (กบท.) */
export function UploadDocument({
  contractId,
  revisions,
  defaultRevisionId,
  onUploaded,
  className,
}: {
  contractId: string;
  revisions: { id: string; revisionNo: number }[];
  defaultRevisionId: string | null;
  onUploaded?: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<DocumentKind>("CONTRACT");
  const [tooBig, setTooBig] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: DocFormState, fd: FormData) => {
    let r: DocFormState;
    try {
      r = await attachDocument(contractId, prev, fd);
    } catch {
      return { message: "อัปโหลดไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
    if (r.ok) {
      setOpen(false);
      setKind("CONTRACT");
      onUploaded?.();
    }
    return r;
  }, {});

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setTooBig(false);
      }}
    >
      <PopoverTrigger className={cn(buttonVariants({ variant: "outline" }), className)}>
        <Plus aria-hidden="true" /> อัปโหลด
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(360px,calc(100vw-32px))] gap-3 rounded-xl p-4 shadow-menu ring-border">
        <PopoverTitle className="text-base font-semibold">อัปโหลดไฟล์</PopoverTitle>
        <form action={formAction} className="flex flex-col gap-3">
          <div>
            <label htmlFor="doc-file" className={label}>
              ไฟล์ <span className="text-ink-subtle">(PDF, JPG, PNG ไม่เกิน 25 MB)</span>
            </label>
            <input
              id="doc-file"
              name="file"
              type="file"
              required
              accept={Object.keys(ACCEPTED_TYPES).join(",")}
              onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > MAX_UPLOAD_BYTES)}
              className="block w-full text-sm file:mr-3 file:rounded-control file:border file:border-input file:bg-surface file:px-3 file:py-2 file:text-sm"
            />
            {tooBig && <p className="mt-1 text-sm text-danger">ไฟล์ใหญ่เกิน 25 MB</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className={kind === "ANNEX" || kind === "OTHER" ? "" : "col-span-2"}>
              <label htmlFor="doc-kind" className={label}>
                ประเภท
              </label>
              <FormSelect id="doc-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)} className={cn(field, "pr-8")}>
                {KINDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {v === "OTHER" ? "อื่น ๆ (ระบุเอง)" : l}
                  </option>
                ))}
              </FormSelect>
            </div>
            {/* ชื่อประเภทที่ระบุเอง — เก็บใน title แสดงเป็นชื่อไฟล์ในหน้าสัญญา */}
            {kind === "OTHER" && (
              <div>
                <label htmlFor="doc-title" className={label}>
                  ระบุประเภท
                </label>
                <input id="doc-title" name="title" maxLength={200} placeholder="เช่น หนังสือยืนยันการใช้บริการ" className={field} />
              </div>
            )}
            {kind === "ANNEX" && (
              <div>
                <label htmlFor="doc-annex" className={label}>
                  เลขผนวก
                </label>
                <FormSelect id="doc-annex" name="annexNo" defaultValue="1" className={cn(field, "pr-8")}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </FormSelect>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="doc-rev" className={label}>
              ผูกกับ
            </label>
            <FormSelect id="doc-rev" name="revisionId" defaultValue={defaultRevisionId ?? ""} className={cn(field, "pr-8")}>
              <option value="">ทั้งสัญญา</option>
              {[...revisions]
                .sort((a, b) => b.revisionNo - a.revisionNo)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${r.revisionNo}`}
                  </option>
                ))}
            </FormSelect>
          </div>
          {state.message && !state.ok && (
            <p role="alert" className="text-sm text-danger">
              {state.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={buttonVariants({ variant: "outline" })}>
              ยกเลิก
            </button>
            <button type="submit" disabled={pending || tooBig} className={buttonVariants({ size: "lg" })}>
              {pending ? "กำลังอัปโหลด…" : "อัปโหลด"}
            </button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
