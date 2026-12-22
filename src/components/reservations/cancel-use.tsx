"use client";

import { useActionState, useState } from "react";
import { cancelConnection, cancelReservation, cancelUsageItem, releaseReservationItem, type FormState } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * ปุ่มข้อความแดง → แผงขอเหตุผล → ยกเลิก (การใช้งาน/การจอง) — เหตุผลบังคับ บันทึกใน audit log;
 * สำเร็จแล้วแผงนี้ปิดเอง และ onDone ปิดแผงของผู้เรียก
 */
type Cfg = {
  trigger: string;
  ariaLabel: string;
  title: string;
  orgName: string;
  hint: string;
  fieldLabel: string;
  placeholder: string;
  submitLabel: string;
  pendingLabel: string;
  dismissLabel: string;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  onDone?: () => void;
  /** ขนาดปุ่มที่กด (ค่าเริ่มต้น lg) */
  triggerSize?: "sm" | "lg";
};

function CancelWithReason(c: Cfg) {
  const [open, setOpen] = useState(false);
  // ปิดแผงทันทีที่ action สำเร็จ (ก่อนข้อมูลที่รีเฟรชมาถึง) — ไม่งั้นแผง core ที่เปลี่ยนเป็นว่างแล้วโผล่ตัวเลือกกำหนดสถานะขึ้นมา
  const run = async (prev: FormState, fd: FormData) => {
    const r = await c.action(prev, fd);
    if (r.ok) {
      setOpen(false);
      c.onDone?.();
    }
    return r;
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={c.ariaLabel} className={cn(buttonVariants({ variant: "outline", size: c.triggerSize ?? "lg" }), "text-danger hover:text-danger")}>
        {c.trigger}
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={c.orgName} title={c.title}>
        {open && <ReasonForm {...c} action={run} />}
      </SidePanel>
    </>
  );
}

function ReasonForm({ hint, fieldLabel, placeholder, submitLabel, pendingLabel, dismissLabel, action }: Cfg) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const e = state.errors ?? {};
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm leading-relaxed text-ink-muted">{hint}</p>
        <Field id="note" label={fieldLabel} required error={e.note}>
          <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder={placeholder} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>{dismissLabel}</SheetClose>
        <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), "bg-danger text-white hover:bg-danger/85")}>
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}

type ItemProps = { reservationId: string; itemId: string; itemLabel: string; orgName: string; onDone: () => void };

/** core/port ที่ใช้งานอยู่ (ใบที่ยืนยันแล้ว/บริษัทใช้งานอยู่) → ว่าง */
export function CancelUseButton({ reservationId, itemId, itemLabel, orgName, onDone }: ItemProps) {
  return (
    <CancelWithReason
      trigger="ยกเลิกการใช้งาน"
      ariaLabel={`ยกเลิกการใช้งาน ${itemLabel}`}
      title={`ยกเลิกการใช้งาน ${itemLabel}`}
      orgName={orgName}
      hint={`${itemLabel} จะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)`}
      fieldLabel="เหตุผลที่ยกเลิกการใช้งาน"
      placeholder="เช่น บริษัทเลิกใช้งาน / บันทึกผิดรายการ"
      submitLabel="ยืนยันยกเลิกการใช้งาน"
      pendingLabel="กำลังยกเลิก…"
      dismissLabel="ไม่ยกเลิก"
      action={cancelUsageItem.bind(null, reservationId, itemId)}
      onDone={onDone}
    />
  );
}

/** core/port ที่จองไว้ (รอ กบข. ยืนยันจอง) → ว่าง */
export function CancelReserveButton({ reservationId, itemId, itemLabel, orgName, onDone }: ItemProps) {
  return (
    <CancelWithReason
      trigger="ยกเลิกการจอง"
      ariaLabel={`ยกเลิกการจอง ${itemLabel}`}
      title={`ยกเลิกการจอง ${itemLabel}`}
      orgName={orgName}
      hint={`${itemLabel} จะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)`}
      fieldLabel="เหตุผลที่ยกเลิกการจอง"
      placeholder="เช่น บริษัทยกเลิกคำขอ / จองผิดรายการ"
      submitLabel="ยืนยันยกเลิกการจอง"
      pendingLabel="กำลังยกเลิก…"
      dismissLabel="ไม่ยกเลิก"
      action={releaseReservationItem.bind(null, reservationId, itemId)}
      onDone={onDone}
    />
  );
}

/** ใบที่ยืนยันแล้วรอเชื่อมต่อใช้งาน → ยกเลิกการเชื่อมต่อ: ทั้งใบกลับเป็นว่าง พร้อมเหตุผลใน audit log */
export function CancelConnectionButton({ reservationId, orgName, onDone }: { reservationId: string; orgName: string; onDone?: () => void }) {
  return (
    <CancelWithReason
      trigger="ยกเลิกการเชื่อมต่อ"
      triggerSize="sm"
      ariaLabel={`ยกเลิกการเชื่อมต่อ ${orgName}`}
      title="ยกเลิกการเชื่อมต่อ"
      orgName={orgName}
      hint="รายการ core/port ทั้งใบจะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)"
      fieldLabel="เหตุผลที่ยกเลิกการเชื่อมต่อ"
      placeholder="เช่น บริษัทยังไม่พร้อมเชื่อมต่อ / เลื่อนการเชื่อมต่อออกไป"
      submitLabel="ยืนยันยกเลิกการเชื่อมต่อ"
      pendingLabel="กำลังยกเลิก…"
      dismissLabel="ไม่ยกเลิก"
      action={cancelConnection.bind(null, reservationId)}
      onDone={onDone}
    />
  );
}

/** ทั้งใบ (จากหน้าต่างรอดำเนินการ) — รายการที่ยังถืออยู่ทั้งหมดกลับเป็นว่าง */
export function CancelReservationButton({ reservationId, orgName }: { reservationId: string; orgName: string }) {
  return (
    <CancelWithReason
      trigger="ยกเลิกการจอง"
      ariaLabel={`ยกเลิกการจอง ${orgName}`}
      title="ยกเลิกการจอง"
      orgName={orgName}
      hint="รายการที่จองไว้ทั้งหมดจะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)"
      fieldLabel="เหตุผลที่ยกเลิกการจอง"
      placeholder="เช่น บริษัทยกเลิกคำขอ / จองผิดรายการ"
      submitLabel="ยืนยันยกเลิกการจอง"
      pendingLabel="กำลังยกเลิก…"
      dismissLabel="ไม่ยกเลิก"
      action={cancelReservation.bind(null, reservationId)}
    />
  );
}
