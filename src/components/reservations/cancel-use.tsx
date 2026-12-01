"use client";

import { useActionState, useEffect, useState } from "react";
import { cancelUsageItem, type FormState } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * ไอคอนถังขยะ → แผงขอเหตุผล → ยกเลิกการใช้งาน core/port 1 รายการ (ใบที่ยืนยันแล้ว/บริษัทใช้งานอยู่)
 * เหตุผลบันทึกใน audit log; สำเร็จแล้วรายการกลับเป็นว่างและ onDone ปิดแผงของผู้เรียก
 */
export function CancelUseButton({ reservationId, itemId, itemLabel, orgName, onDone }: { reservationId: string; itemId: string; itemLabel: string; orgName: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`ยกเลิกการใช้งาน ${itemLabel}`}
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "text-danger hover:text-danger")}
      >
        ยกเลิกการใช้งาน
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={orgName} title={`ยกเลิกการใช้งาน ${itemLabel}`}>
        {open && <CancelUseForm reservationId={reservationId} itemId={itemId} itemLabel={itemLabel} onDone={onDone} />}
      </SidePanel>
    </>
  );
}

function CancelUseForm({ reservationId, itemId, itemLabel, onDone }: { reservationId: string; itemId: string; itemLabel: string; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(cancelUsageItem.bind(null, reservationId, itemId), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm leading-relaxed text-ink-muted">{itemLabel} จะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)</p>
        <Field id="note" label="เหตุผลที่ยกเลิกการใช้งาน" required error={e.note}>
          <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder="เช่น บริษัทเลิกใช้งาน / บันทึกผิดรายการ" className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ไม่ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), "bg-danger text-white hover:bg-danger/85")}>
          {pending ? "กำลังยกเลิก…" : "ยืนยันยกเลิกการใช้งาน"}
        </button>
      </div>
    </form>
  );
}
