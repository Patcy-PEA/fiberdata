import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** ผู้ใช้ที่ไม่ใช่ กบท. เปิดหน้าสร้าง/แก้ไขสัญญาตรง ๆ (REQUIREMENTS §2: TECH/EXEC ดูอย่างเดียว) */
export function ReadOnly({ backHref, message = "การสร้างหรือแก้ไขสัญญาทำได้เฉพาะ กบท. (บริหารสัญญา)" }: { backHref: string; message?: string }) {
  return (
    <section className="max-w-[640px] rounded-card border border-border bg-card px-6 py-10 text-center shadow-card">
      <p className="mb-1 text-lg font-semibold">แก้ไขไม่ได้</p>
      <p className="mb-6 text-sm text-ink-muted">{message}</p>
      <Link href={backHref} className={buttonVariants({ variant: "outline", size: "lg" })}>
        กลับ
      </Link>
    </section>
  );
}
