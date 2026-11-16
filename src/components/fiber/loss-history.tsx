"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { addLoss, deleteLoss, type FormState } from "@/app/(app)/fiber/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { LossRow } from "@/lib/fiber/load";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { panelBody, panelFooter, SidePanel } from "./side-panel";

const DATE_HINT = "วว/ดด/ปปปป (พ.ศ.)";

/** ประวัติ Loss (ผลทดสอบ OTDR) ราย core — บันทึก/ลบได้เฉพาะ กบข./กดส. (REQUIREMENTS §2) */
export function LossHistory({ segmentId, route, loss, totalCores, canRecord }: { segmentId: string; route: string; loss: LossRow[]; totalCores: number; canRecord: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="loss-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div>
          <h2 id="loss-title" className="text-lg font-semibold">
            ประวัติ Loss
          </h2>
          <p className="text-sm text-ink-muted">{loss.length ? `ผลทดสอบ OTDR ${loss.length} รายการ · ล่าสุดอยู่บน` : "ผลทดสอบ OTDR ราย core (ทดสอบปีละ 2 ครั้ง)"}</p>
        </div>
        {canRecord && (
          <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline" })}>
            <Plus aria-hidden="true" /> บันทึกผลทดสอบ
          </button>
        )}
      </div>

      {loss.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีผลทดสอบ OTDR ของเส้นทางนี้{canRecord ? " — กด “บันทึกผลทดสอบ”" : ""}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-divider text-left text-ink-muted">
                <th scope="col" className="px-5 py-2.5 font-medium">
                  วันที่ทดสอบ
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  core
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Loss (dB)
                </th>
                {canRecord && (
                  <th scope="col" className="w-14 px-3 py-2.5">
                    <span className="sr-only">ลบ</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider tabular-nums">
              {loss.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-2.5 whitespace-nowrap">{formatDmyBE(l.measuredAt)}</td>
                  <td className="px-3 py-2.5 font-medium">core {l.coreNumber}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-primary">{l.lossDb}</td>
                  {canRecord && (
                    <td className="px-3 py-1 text-right">
                      <ConfirmDelete
                        action={deleteLoss.bind(null, segmentId, l.id)}
                        title="ลบผลทดสอบ?"
                        description={`ลบผลทดสอบ core ${l.coreNumber} วันที่ ${formatDmyBE(l.measuredAt)} (${l.lossDb} dB) — ประวัติการลบจะถูกบันทึกไว้`}
                        triggerLabel={`ลบผลทดสอบ core ${l.coreNumber} วันที่ ${formatDmyBE(l.measuredAt)}`}
                        triggerClassName="inline-flex size-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                        trigger={<Trash2 className="size-4" aria-hidden="true" />}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canRecord && (
        <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={route} title="บันทึกผลทดสอบ OTDR">
          {open && <LossForm segmentId={segmentId} totalCores={totalCores} onDone={() => setOpen(false)} />}
        </SidePanel>
      )}
    </section>
  );
}

function LossForm({ segmentId, totalCores, onDone }: { segmentId: string; totalCores: number; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(addLoss.bind(null, segmentId), {});
  const e = state.errors ?? {};
  const v = state.values;

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form key={v ? JSON.stringify(v) : "init"} action={formAction} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="coreNumber" label="core" required error={e.coreNumber}>
          <select {...fieldProps("coreNumber", e.coreNumber)} defaultValue={v?.coreNumber ?? ""} required className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— เลือก core —</option>
            {Array.from({ length: totalCores }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                core {i + 1}
              </option>
            ))}
          </select>
        </Field>
        <Field id="measuredAt" label="วันที่ทดสอบ" required hint={DATE_HINT} error={e.measuredAt}>
          <input {...fieldProps("measuredAt", e.measuredAt, DATE_HINT)} defaultValue={v?.measuredAt ?? ""} required inputMode="numeric" maxLength={10} placeholder="01/11/2569" className={cn(inputCls, "h-11 tabular-nums")} />
        </Field>
        <Field id="lossDb" label="ค่า Loss (dB)" required hint="0–99.99" error={e.lossDb}>
          <input {...fieldProps("lossDb", e.lossDb, "0–99.99")} defaultValue={v?.lossDb ?? ""} required inputMode="decimal" maxLength={5} placeholder="เช่น 3.25" className={cn(inputCls, "h-11 tabular-nums")} />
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
