"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/(app)/fiber/actions";
import { buttonVariants } from "@/components/ui/button";
import type { SegmentDetail } from "@/lib/fiber/load";
import { cn } from "@/lib/utils";

const dangerBtn = "bg-danger text-white hover:bg-danger/85 aria-expanded:bg-danger/85";

/**
 * การ์ดลบเส้นทาง (เฉพาะ กบท.) — กดได้เสมอ
 * ยังมีสิ่งที่ต้องจัดการ (สัญญาที่ใช้งานอยู่ยังใช้ / core ที่ตั้งสถานะไว้) → บอกรายการพร้อมลิงก์ไปจัดการ
 * จัดการครบแล้ว → ยืนยันลบ; ถ้าสัญญาฉบับเก่าหรือไฟล์ยังอ้างถึง เส้นทางถูกซ่อนไว้เป็นประวัติแทนการลบจริง
 */
export function DeleteSegment({
  action,
  route,
  blockers,
  keepsHistory,
}: {
  action: () => Promise<FormState>;
  route: string;
  blockers: SegmentDetail["deleteBlockers"];
  /** มีสัญญา (ทุกฉบับ) หรือไฟล์อ้างถึง → ซ่อนแทนการลบจริง */
  keepsHistory: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});
  const blocked = blockers.contracts.length > 0 || blockers.cores.length > 0;

  return (
    <section aria-label="ลบเส้นทาง" className="rounded-card border border-danger/25 bg-card px-5 py-4 shadow-card">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={cn(buttonVariants({ size: "lg" }), dangerBtn, "w-full")}>
          <Trash2 aria-hidden="true" /> ลบเส้นทาง
        </Dialog.Trigger>
        {blocked && <p className="mt-2 text-sm leading-relaxed text-ink-muted">ต้องจัดการสัญญาหรือ core ที่ยังใช้เส้นทางนี้ก่อน — กดเพื่อดูรายการ</p>}
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card bg-card p-6 shadow-menu transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger" aria-hidden="true">
              <Trash2 className="size-5" />
            </div>
            {blocked ? (
              <>
                <Dialog.Title className="mb-2 text-center text-lg font-semibold">ต้องจัดการก่อนลบเส้นทางนี้</Dialog.Title>
                <Dialog.Description className="text-center text-sm leading-relaxed text-ink-muted">
                  <span className="font-medium text-ink">{route}</span> ยังถูกใช้อยู่ — จัดการรายการด้านล่างให้ครบแล้วกลับมาลบอีกครั้ง
                </Dialog.Description>
                {blockers.contracts.length > 0 && (
                  <div className="mt-5">
                    <h3 className="mb-1 text-sm font-semibold">สัญญาที่ใช้งานอยู่ยังใช้เส้นทางนี้</h3>
                    <p className="mb-2 text-sm text-ink-muted">แก้ไขสัญญา (ฉบับแก้ไขใหม่) ให้ไม่ใช้เส้นทางนี้ หรือย้ายไปเส้นทางอื่น</p>
                    <ul className="divide-y divide-divider rounded-xl border border-border">
                      {blockers.contracts.map((k) => (
                        <li key={k.contractId}>
                          <Link
                            href={`/contracts/${k.contractId}`}
                            className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-primary">{k.contractNo}</span>
                              <span className="block text-sm break-words text-ink-muted">{k.companyName}</span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {blockers.cores.length > 0 && (
                  <div className="mt-5">
                    <h3 className="mb-1 text-sm font-semibold">core ที่ตั้งสถานะไว้</h3>
                    <p className="text-sm leading-relaxed text-ink-muted">
                      ปรับ core <span className="font-semibold text-primary tabular-nums">{blockers.cores.join(", ")}</span> เป็น “ว่าง” ในตาราง core ของหน้านี้
                    </p>
                  </div>
                )}
                <Dialog.Close className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-6 w-full")}>ปิด</Dialog.Close>
              </>
            ) : (
              <>
                <Dialog.Title className="mb-2 text-center text-lg font-semibold">ยืนยันลบเส้นทางนี้?</Dialog.Title>
                <Dialog.Description className="text-center text-sm leading-relaxed text-ink-muted">
                  <span className="font-medium text-ink">{route}</span>
                  {keepsHistory
                    ? " จะถูกซ่อนจากรายการเส้นทางและตัวเลือกในสัญญา แต่สัญญาฉบับเดิมที่เคยใช้ ไฟล์แนบ และผล OTDR ยังเปิดดูได้เป็นประวัติ"
                    : " พร้อม core และประวัติ Loss ของเส้นทางจะถูกลบออกจากระบบ"}{" "}
                  — ประวัติการลบจะถูกบันทึกไว้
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
              </>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
