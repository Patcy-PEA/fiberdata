"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { buttonVariants } from "@/components/ui/button";
import type { SharedContract } from "@/lib/customers/delete";
import { cn } from "@/lib/utils";

const dangerBtn = "bg-danger text-white hover:bg-danger/85 aria-expanded:bg-danger/85";

/** การ์ดลบคู่สัญญา (เฉพาะ กบท.) — กดแล้วเด้ง modal ยืนยันอีกครั้ง */
export function DeleteCustomer({
  action,
  companyName,
  contractCount,
  sharedIn = [],
}: {
  action: () => Promise<FormState>;
  companyName: string;
  contractCount: number;
  /** สัญญาของรายอื่นที่มีคู่สัญญานี้ในกลุ่มใช้ร่วม — เตือนเท่านั้น ไม่บล็อกการลบ */
  sharedIn?: SharedContract[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <section aria-label="ลบคู่สัญญา" className="rounded-card border border-danger/25 bg-card px-5 py-4 shadow-card">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={cn(buttonVariants({ size: "lg" }), dangerBtn, "w-full")}>
          <Trash2 aria-hidden="true" /> ลบคู่สัญญา
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-card p-6 shadow-menu transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger" aria-hidden="true">
              <Trash2 className="size-5" />
            </div>
            <Dialog.Title className="mb-2 text-center text-lg font-semibold">ยืนยันลบคู่สัญญานี้?</Dialog.Title>
            <Dialog.Description className="text-center text-sm leading-relaxed text-ink-muted">
              <span className="font-medium text-ink">{companyName}</span>
              {contractCount > 0 ? ` และสัญญา ${contractCount} ฉบับที่ผูกอยู่` : ""} จะถูกลบออกจากระบบ — ประวัติการลบจะถูกบันทึกไว้
            </Dialog.Description>
            {sharedIn.length > 0 && (
              <div role="note" className="mt-4 flex gap-2.5 rounded-lg border border-brand-gold/40 bg-brand-gold/10 px-3 py-2.5 text-left text-sm leading-relaxed text-ink">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <p>
                  คู่สัญญานี้อยู่ในกลุ่มใช้ร่วมของสัญญา{" "}
                  {sharedIn.map((x, i) => (
                    <span key={x.contractNo}>
                      {i > 0 && ", "}
                      <span className="font-medium">{x.contractNo}</span> ({x.companyName})
                    </span>
                  ))}{" "}
                  — เมื่อลบ ชื่อจะหายจากกลุ่มใช้ร่วมของสัญญาดังกล่าว ยอดค่าบริการที่บันทึกไว้ไม่เปลี่ยน
                </p>
              </div>
            )}
            {state.message && (
              <p role="alert" className="mt-4 rounded-lg bg-danger/5 px-3 py-2 text-sm text-danger">
                {state.message}
              </p>
            )}
            <form action={formAction} className="mt-6 grid grid-cols-2 gap-2">
              <Dialog.Close className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</Dialog.Close>
              <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), dangerBtn)}>
                {pending ? "กำลังลบ…" : "ยืนยันลบ"}
              </button>
            </form>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
