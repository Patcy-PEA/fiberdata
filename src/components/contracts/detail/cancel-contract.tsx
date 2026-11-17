"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Ban, RotateCcw } from "lucide-react";
import { useActionState, useState, type ReactNode } from "react";
import { cancelContract, reactivateContract, type HeaderFormState } from "@/app/(app)/contracts/actions";
import { Field, fieldProps, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";

const dangerBtn = "bg-danger text-white hover:bg-danger/85";
const popup =
  "fixed top-1/2 left-1/2 z-50 w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-card p-6 shadow-menu transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0";
const backdrop = "fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0";

function Modal({ open, onOpenChange, trigger, children }: { open: boolean; onOpenChange: (o: boolean) => void; trigger: ReactNode; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger}
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup className={popup}>{children}</Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * ยกเลิกสัญญา (กบท.) — มีหนังสือแจ้งยกเลิกจริง: ระบุวันที่ยกเลิกมีผล; core ว่างตั้งแต่วันนั้น
 * สัญญาที่ยกเลิกแล้วแสดงวันที่ยกเลิก + "กลับมาใช้งาน" (กรณีกดยกเลิกผิด)
 */
export function CancelContract({ contractId, contractNo, cancelledFrom, cancelRef }: { contractId: string; contractNo: string; cancelledFrom: string | null; cancelRef: string | null }) {
  return cancelledFrom ? (
    <Reactivate contractId={contractId} contractNo={contractNo} cancelledFrom={cancelledFrom} cancelRef={cancelRef} />
  ) : (
    <Cancel contractId={contractId} contractNo={contractNo} />
  );
}

function Cancel({ contractId, contractNo }: { contractId: string; contractNo: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<HeaderFormState, FormData>(async (prev, fd) => {
    const r = await cancelContract(contractId, prev, fd);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  const [from, setFrom] = useState("");
  const [ref, setRef] = useState("");
  const e = state.errors ?? {};


  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Dialog.Trigger className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full border-danger/40 text-danger hover:bg-danger/5 hover:text-danger")}>
          <Ban aria-hidden="true" /> ยกเลิกสัญญา
        </Dialog.Trigger>
      }
    >
      <Dialog.Title className="mb-1 text-lg font-semibold">ยกเลิกสัญญา {contractNo}</Dialog.Title>
      <Dialog.Description className="mb-4 text-sm leading-relaxed text-ink-muted">
        ใช้เมื่อคู่สัญญาแจ้งยกเลิก — ค่าบริการคิดถึงวันก่อนวันที่ยกเลิก core ว่างตั้งแต่วันนั้น ข้อมูลและประวัติยังอยู่ครบ (ถ้าเพิ่มสัญญาผิด ใช้ “ลบสัญญา”)
      </Dialog.Description>
      <form action={formAction} noValidate className="flex flex-col gap-4">
        {state.message && (
          <p role="alert" className="rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        )}
        <Field id="cancelledFrom" label="ยกเลิกมีผลตั้งแต่" required hint="วว/ดด/ปปปป (พ.ศ.)" error={e.cancelledFrom}>
          <input
            {...fieldProps("cancelledFrom", e.cancelledFrom, "วว/ดด/ปปปป (พ.ศ.)")}
            name="cancelledFrom"
            value={from}
            onChange={(x) => setFrom(x.target.value)}
            inputMode="numeric"
            maxLength={10}
            placeholder="01/01/2570"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>
        <Field id="cancelRef" label="เลขที่หนังสือแจ้งยกเลิก" hint="ไม่บังคับ">
          <input {...fieldProps("cancelRef", undefined, "ไม่บังคับ")} name="cancelRef" value={ref} onChange={(x) => setRef(x.target.value)} maxLength={200} className={cn(inputCls, "h-11")} />
        </Field>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Dialog.Close className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</Dialog.Close>
          <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), dangerBtn)}>
            {pending ? "กำลังบันทึก…" : "ยืนยันยกเลิกสัญญา"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Reactivate({ contractId, contractNo, cancelledFrom, cancelRef }: { contractId: string; contractNo: string; cancelledFrom: string; cancelRef: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<HeaderFormState>(async () => {
    const r = await reactivateContract(contractId);
    if (r.ok) setOpen(false);
    return r;
  }, {});


  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-lg bg-danger/5 px-3 py-2.5 text-sm text-danger tabular-nums">
        ยกเลิกสัญญาตั้งแต่ {formatDmyBE(cancelledFrom)}
        {cancelRef && <span className="text-ink-muted"> · หนังสือ {cancelRef}</span>}
      </p>
      <Modal
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Dialog.Trigger className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}>
            <RotateCcw aria-hidden="true" /> กลับมาใช้งาน
          </Dialog.Trigger>
        }
      >
        <Dialog.Title className="mb-1 text-lg font-semibold">ให้ {contractNo} กลับมาใช้งาน?</Dialog.Title>
        <Dialog.Description className="text-sm leading-relaxed text-ink-muted">ใช้เมื่อกดยกเลิกผิด — วันสิ้นสุดกลับเป็นของฉบับล่าสุด core ที่คืนไปแล้วจองกลับตามเลขในสัญญาถ้ายังว่าง ที่เหลือเป็น “รอระบุ”</Dialog.Description>
        {state.message && (
          <p role="alert" className="mt-4 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        )}
        <form action={formAction} className="mt-6 grid grid-cols-2 gap-2">
          <Dialog.Close className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</Dialog.Close>
          <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
            {pending ? "กำลังบันทึก…" : "กลับมาใช้งาน"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
