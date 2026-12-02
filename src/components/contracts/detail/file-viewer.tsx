"use client";

import { Download, FileText, Maximize2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteDocument } from "@/app/(app)/contracts/document-actions";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { DOCUMENT_KIND_LABEL } from "@/lib/contracts/labels";
import type { DocumentRow } from "@/lib/contracts/load-detail";
import { cn } from "@/lib/utils";
import { FilePreview } from "../file-preview";
import { card } from "./bits";
import { UploadDocument } from "./upload-document";

const docLabel = (d: DocumentRow) =>
  d.title ?? `${DOCUMENT_KIND_LABEL[d.kind as keyof typeof DOCUMENT_KIND_LABEL] ?? d.kind}${d.annexNo ? ` ${d.annexNo}` : ""}`;

const frameH = "h-[420px] xl:h-[640px]";

function DeleteButton({ doc }: { doc: DocumentRow }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setMessage(null);
      }}
    >
      <PopoverTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-danger hover:text-danger")}>
        <Trash2 aria-hidden="true" /> ลบ
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(320px,calc(100vw-32px))] gap-3 rounded-xl p-4 shadow-menu ring-border">
        <PopoverTitle className="text-base font-semibold">ลบไฟล์นี้?</PopoverTitle>
        <PopoverDescription className="text-sm leading-relaxed break-words text-ink-muted">
          “{doc.fileName}” จะถูกลบออกจากสัญญาและที่เก็บไฟล์ การลบจะบันทึกในประวัติการแก้ไข
        </PopoverDescription>
        {message && (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonVariants({ variant: "outline" })}>
            ไม่ลบ
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                try {
                  const r = await deleteDocument(doc.id);
                  if (r.ok) setOpen(false);
                  else setMessage(r.message ?? "ลบไม่สำเร็จ");
                } catch {
                  setMessage("ลบไม่สำเร็จ ลองใหม่อีกครั้ง");
                }
              })
            }
            className={cn(buttonVariants(), "bg-danger text-white hover:bg-danger/85")}
          >
            {pending ? "กำลังลบ…" : "ลบไฟล์"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Preview({ doc }: { doc: DocumentRow }) {
  return <FilePreview url={`/api/documents/${doc.id}`} fileName={doc.fileName} mimeType={doc.mimeType} frameClass={frameH} />;
}

/** ซ้าย: ไฟล์ของฉบับที่เลือก + ไฟล์ระดับสัญญา — เปิดดูในหน้า ดาวน์โหลด เต็มจอ ลบ/อัปโหลด (กบท.) */
export function FileViewer({
  docs,
  contractId,
  selectedRevisionId,
  canEdit,
  revisions,
}: {
  docs: DocumentRow[];
  contractId: string;
  selectedRevisionId: string | null;
  canEdit: boolean;
  revisions: { id: string; revisionNo: number }[];
}) {
  // ฉบับที่เลือก → ระดับสัญญา → (ดูครั้งที่ ≥ 1) สัญญาต้นฉบับที่ผูกกับครั้งที่ 0 (/contracts/new ผูกไว้ที่ revision 0)
  const selectedNo = revisions.find((r) => r.id === selectedRevisionId)?.revisionNo ?? null;
  const ordered = [
    ...docs.filter((d) => selectedRevisionId != null && d.revisionId === selectedRevisionId),
    ...docs.filter((d) => d.revisionId == null),
    ...(selectedNo != null && selectedNo !== 0 ? docs.filter((d) => d.revisionNo === 0 && d.kind === "CONTRACT") : []),
  ];
  // ไฟล์สัญญาขึ้นก่อนเสมอ — เป็นไฟล์ที่เปิดโดยค่าเริ่มต้น (sort เสถียร ลำดับอื่นคงเดิม)
  const unique = ordered.filter((d, i) => ordered.findIndex((x) => x.id === d.id) === i);
  const shown = [...unique.filter((d) => d.kind === "CONTRACT"), ...unique.filter((d) => d.kind !== "CONTRACT")];
  // "newest" = หลังอัปโหลดเสร็จ เลือกไฟล์ล่าสุดเมื่อรายการรีเฟรช
  const [sel, setSel] = useState<string | null>(null);
  const newest = shown.reduce<DocumentRow | null>((a, d) => (!a || new Date(d.uploadedAt) > new Date(a.uploadedAt) ? d : a), null);
  const current = sel === "newest" ? newest : (shown.find((d) => d.id === sel) ?? shown[0] ?? null);

  const upload = canEdit && (
    <UploadDocument contractId={contractId} revisions={revisions} defaultRevisionId={selectedRevisionId} onUploaded={() => setSel("newest")} />
  );

  return (
    <section aria-label="ไฟล์สัญญา" className={cn(card, "min-w-0 xl:sticky xl:top-6")}>
      <div className="flex flex-wrap items-center gap-2 border-b border-divider px-3 py-2.5">
        <div role="group" aria-label="เลือกไฟล์" className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {shown.map((d) => {
            const on = d.id === current?.id;
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                title={d.fileName}
                onClick={() => setSel(d.id)}
                className={cn(
                  "inline-flex min-h-9 max-w-full items-center rounded-full border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary font-medium text-white" : "border-input bg-surface text-ink hover:border-brand-purple/40",
                )}
              >
                <span className="truncate">{docLabel(d)}</span>
              </button>
            );
          })}
        </div>
        {upload}
      </div>

      {current ? (
        <div className="flex flex-col gap-2 p-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="flex min-w-0 flex-1 basis-full items-center gap-1.5 text-sm text-ink-muted sm:basis-0">
              <FileText className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate" title={current.fileName}>
                {current.fileName}
              </span>
            </p>
            <a href={`/api/documents/${current.id}?download=1`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Download aria-hidden="true" /> ดาวน์โหลด
            </a>
            <a href={`/api/documents/${current.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Maximize2 aria-hidden="true" /> เปิดเต็มจอ
            </a>
            {canEdit && <DeleteButton key={current.id} doc={current} />}
          </div>
          <Preview key={current.id} doc={current} />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
          <FileText className="size-8 text-ink-subtle" aria-hidden="true" />
          <p className="text-sm text-ink-muted">ยังไม่มีไฟล์ของฉบับนี้</p>
        </div>
      )}
    </section>
  );
}
