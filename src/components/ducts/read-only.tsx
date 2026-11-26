import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** ผู้ใช้ที่ไม่ใช่ กบท./กบข./กดส. เปิดหน้าเพิ่ม/แก้ไขจุดท่อตรงๆ — ผู้บริหารดูอย่างเดียว */
export function ReadOnlyNotice({ backHref = "/ducts" }: { backHref?: string }) {
  return (
    <section className="max-w-[640px] rounded-card border border-border bg-card px-6 py-10 text-center shadow-card">
      <p className="mb-1 text-lg font-semibold">สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว</p>
      <p className="mb-6 text-sm text-ink-muted">การเพิ่มหรือแก้ไขท่อร้อยสายทำได้เฉพาะ กบท. และ กบข./กดส.</p>
      <Link href={backHref} className={buttonVariants({ variant: "outline", size: "lg" })}>
        กลับ
      </Link>
    </section>
  );
}
