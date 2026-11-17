"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Trash2 } from "lucide-react";
import { useActionState, useState, type ReactNode } from "react";
import type { ContractFormState } from "@/app/(app)/contracts/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const dangerBtn = "bg-danger text-white hover:bg-danger/85 aria-expanded:bg-danger/85";

/** การ์ดลบสัญญา (เฉพาะ กบท., กรณีเพิ่มสัญญาผิด) — แบบเดียวกับลบคู่สัญญา: กดแล้วเด้ง modal ยืนยันอีกครั้ง */
export function DeleteContract({
  action,
  contractNo,
  companyName,
  revisionCount,
  fileCount,
  children,
}: {
  action: () => Promise<ContractFormState>;
  contractNo: string;
  companyName: string;
  revisionCount: number;
  fileCount: number;
  /** ปุ่มอื่นในการ์ดเดียวกัน (ยกเลิกสัญญา / กลับมาใช้งาน) แสดงเหนือปุ่มลบ */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});
  const extras = [revisionCount > 1 ? `ทั้ง ${revisionCount} ฉบับ` : null, fileCount ? `ไฟล์ ${fileCount} ไฟล์` : null].filter(Boolean).join(" · ");

  return (
    <section aria-label="ลบสัญญา" className="flex flex-col gap-3 rounded-card border border-danger/25 bg-card px-5 py-4 shadow-card">
      {children}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={cn(buttonVariants({ size: "lg" }), dangerBtn, "w-full")}>
          <Trash2 aria-hidden="true" /> ลบสัญญา
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-card p-6 shadow-menu transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger" aria-hidden="true">
              <Trash2 className="size-5" />
            </div>
            <Dialog.Title className="mb-2 text-center text-lg font-semibold">ยืนยันลบสัญญานี้?</Dialog.Title>
            <Dialog.Description className="text-center text-sm leading-relaxed text-ink-muted">
              <span className="font-medium text-ink">{contractNo}</span> ({companyName}){extras ? ` ${extras}` : ""} จะถูกลบออกจากระบบ core ที่ใช้อยู่กลับเป็นว่าง — ใช้เมื่อเพิ่มสัญญาผิด ลบแล้วกู้คืนไม่ได้
              ประวัติการลบจะถูกบันทึกไว้
            </Dialog.Description>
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
