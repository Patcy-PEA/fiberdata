"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Eye, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { addOtdr, deleteLoss, deleteOtdr, type FormState } from "@/app/(app)/fiber/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { LossRow, OtdrTest } from "@/lib/fiber/load";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACCEPT, docUrl, FILE_HINT, fileActions, fileIconBtn, FileThumb } from "./file-bits";
import { FilePreviewModal } from "./file-preview-modal";
import { keepValues, panelBody, panelFooter, SidePanel } from "./side-panel";

const DATE_HINT = "วว/ดด/ปปปป (พ.ศ.)";

/**
 * ผลทดสอบ OTDR — 1 ครั้ง = ไฟล์ผล + วันที่ทดสอบ + ค่า Loss ราย core (ถ้ากรอก)
 * ทุกคนเปิดดูได้, บันทึก/ลบได้เฉพาะ กบข./กดส. (REQUIREMENTS §2)
 */
export function LossHistory({ segmentId, route, otdr, loss, totalCores, canRecord }: { segmentId: string; route: string; otdr: OtdrTest[]; loss: LossRow[]; totalCores: number; canRecord: boolean }) {
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<OtdrTest | null>(null);
  const count = otdr.length + (loss.length ? 1 : 0);

  return (
    <section aria-labelledby="loss-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div>
          <h2 id="loss-title" className="text-lg font-semibold">
            ผลทดสอบ OTDR
          </h2>
          <p className="text-sm text-ink-muted">{otdr.length ? `${otdr.length} ครั้ง · ล่าสุดอยู่บน` : "แนบไฟล์ผลทดสอบ (ทดสอบปีละ 2 ครั้ง)"}</p>
        </div>
        {canRecord && (
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline" })}>
            <Plus aria-hidden="true" /> บันทึกผล OTDR
          </button>
        )}
      </div>

      {count === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีผลทดสอบ OTDR ของเส้นทางนี้{canRecord ? " — กด “บันทึกผล OTDR”" : ""}</p>
      ) : (
        <ul className="divide-y divide-divider">
          {otdr.map((t) => (
            <li key={t.documentId} className="flex items-start gap-3 px-5 py-3.5">
              <a href={docUrl(t.documentId)} target="_blank" rel="noopener" className="group flex min-w-0 flex-1 gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <FileThumb id={t.documentId} mimeType={t.mimeType} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-primary tabular-nums group-hover:underline">ทดสอบ {t.measuredAt ? formatDmyBE(t.measuredAt) : "ไม่ระบุวันที่"}</span>
                  <span className="block truncate text-sm text-ink-muted">{t.fileName}</span>
                  {t.losses.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {t.losses.map((l) => (
                        <span key={l.coreNumber} className="inline-flex h-6 items-center rounded-full bg-brand-purple-tint px-2.5 text-xs font-medium text-primary tabular-nums">
                          core {l.coreNumber}: {l.lossDb} dB
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </a>
              <div className={fileActions}>
                <button type="button" onClick={() => setViewing(t)} aria-haspopup="dialog" aria-label={`ดูผล OTDR วันที่ ${formatDmyBE(t.measuredAt)}`} title="ดูไฟล์" className={fileIconBtn}>
                  <Eye className="size-4" aria-hidden="true" />
                </button>
                {canRecord && (
                  <ConfirmDelete
                    action={deleteOtdr.bind(null, segmentId, t.documentId)}
                    title="ลบผล OTDR?"
                    description={`ลบไฟล์ผลทดสอบวันที่ ${formatDmyBE(t.measuredAt)}${t.losses.length ? ` และค่า Loss ${t.losses.length} core` : ""} — ประวัติการลบจะถูกบันทึกไว้`}
                    triggerLabel={`ลบผล OTDR วันที่ ${formatDmyBE(t.measuredAt)}`}
                    triggerClassName={fileIconBtn}
                    trigger={<Trash2 className="size-4" aria-hidden="true" />}
                  />
                )}
              </div>
            </li>
          ))}
          {loss.length > 0 && (
            <li className="px-5 py-3.5">
              <p className="mb-2 text-sm font-medium text-ink-muted">ค่า Loss ที่บันทึกไว้โดยไม่มีไฟล์</p>
              <ul className="flex flex-col gap-1 text-sm tabular-nums">
                {loss.map((l) => (
                  <li key={l.id} className="flex items-center gap-3">
                    <span className="w-24">{formatDmyBE(l.measuredAt)}</span>
                    <span className="flex-1">
                      core {l.coreNumber}: <span className="font-semibold text-primary">{l.lossDb} dB</span>
                    </span>
                    {canRecord && (
                      <div className={fileActions}>
                        <ConfirmDelete
                          action={deleteLoss.bind(null, segmentId, l.id)}
                          title="ลบค่า Loss?"
                          description={`ลบค่า Loss core ${l.coreNumber} วันที่ ${formatDmyBE(l.measuredAt)} — ประวัติการลบจะถูกบันทึกไว้`}
                          triggerLabel={`ลบค่า Loss core ${l.coreNumber} วันที่ ${formatDmyBE(l.measuredAt)}`}
                          triggerClassName={fileIconBtn}
                          trigger={<Trash2 className="size-4" aria-hidden="true" />}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          )}
        </ul>
      )}

      <FilePreviewModal
        file={
          viewing && { id: viewing.documentId, title: `ผล OTDR ทดสอบ ${viewing.measuredAt ? formatDmyBE(viewing.measuredAt) : "ไม่ระบุวันที่"}`, fileName: viewing.fileName, mimeType: viewing.mimeType }
        }
        url={docUrl}
        onClose={() => setViewing(null)}
      />

      {canRecord && (
        <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={route} title="บันทึกผล OTDR">
          {open && <OtdrForm segmentId={segmentId} totalCores={totalCores} onDone={() => setOpen(false)} />}
        </SidePanel>
      )}
    </section>
  );
}

type Row = { key: number; core: string; db: string };

function OtdrForm({ segmentId, totalCores, onDone }: { segmentId: string; totalCores: number; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    try {
      return await addOtdr(segmentId, prev, fd);
    } catch {
      return { message: "บันทึกไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
  }, {});
  // ค่าในฟอร์มเป็น state — ส่งไม่ผ่านแล้วค่าที่กรอกยังอยู่ (ส่งด้วย keepValues จึงไม่รีเซ็ตไฟล์ที่เลือก)
  const [measuredAt, setMeasuredAt] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => {
    setRows((rs) => [...rs, { key: nextKey, core: "", db: "" }]);
    setNextKey((k) => k + 1);
  };

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="file" label="ไฟล์ผล OTDR" required hint={FILE_HINT} error={e.file}>
          <input
            {...fieldProps("file", e.file, FILE_HINT)}
            type="file"
            accept={ACCEPT}
            required
            className={cn(inputCls, "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary")}
          />
        </Field>
        <Field id="measuredAt" label="วันที่ทดสอบ" required hint={DATE_HINT} error={e.measuredAt}>
          <input
            {...fieldProps("measuredAt", e.measuredAt, DATE_HINT)}
            value={measuredAt}
            onChange={(x) => setMeasuredAt(x.target.value)}
            required
            inputMode="numeric"
            maxLength={10}
            placeholder="01/11/2569"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>

        <fieldset className="flex flex-col gap-2 border-t border-divider pt-5">
          <legend className="float-left mb-1 w-full text-sm font-medium">ค่า Loss ราย core</legend>
          <p className="text-sm text-ink-muted">ไม่บังคับ — กรอกเมื่อต้องการให้แสดงค่าล่าสุดในรายละเอียด core</p>
          {rows.map((r, i) => {
            const err = e[`losses.${i}`];
            return (
              <div key={r.key} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <FormSelect
                    name="lossCore"
                    aria-label={`core แถวที่ ${i + 1}`}
                    aria-invalid={err ? true : undefined}
                    value={r.core}
                    onChange={(x) => update(r.key, { core: x.target.value })}
                    className={cn(inputCls, "h-11 flex-1 pr-8")}
                  >
                    <option value="">— core —</option>
                    {Array.from({ length: totalCores }, (_, n) => (
                      <option key={n + 1} value={n + 1}>
                        core {n + 1}
                      </option>
                    ))}
                  </FormSelect>
                  <input
                    name="lossDb"
                    aria-label={`ค่า Loss (dB) แถวที่ ${i + 1}`}
                    aria-invalid={err ? true : undefined}
                    value={r.db}
                    onChange={(x) => update(r.key, { db: x.target.value })}
                    inputMode="decimal"
                    maxLength={5}
                    placeholder="dB"
                    className={cn(inputCls, "h-11 w-24 tabular-nums")}
                  />
                  <button
                    type="button"
                    aria-label={`ลบแถวที่ ${i + 1}`}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {err && <p className="text-sm text-danger">{err}</p>}
              </div>
            );
          })}
          <button type="button" onClick={addRow} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <Plus aria-hidden="true" /> เพิ่มค่า Loss
          </button>
        </fieldset>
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
