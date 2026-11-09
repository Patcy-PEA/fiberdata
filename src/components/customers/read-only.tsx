import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** ผู้ใช้ที่ไม่ใช่ กบท. เปิดหน้าแก้ไขตรงๆ (REQUIREMENTS §2: TECH/EXEC ดูอย่างเดียว) */
export function ReadOnlyNotice({ backHref = "/customers" }: { backHref?: string }) {
  return (
    <section className="max-w-[640px] rounded-card border border-border bg-card px-6 py-10 text-center shadow-card">
      <p className="mb-1 text-[17px] font-semibold">สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว</p>
      <p className="mb-6 text-sm text-ink-muted">การเพิ่มหรือแก้ไขข้อมูลลูกค้าทำได้เฉพาะ กบท. (บริหารสัญญา)</p>
      <Link href={backHref} className={buttonVariants({ variant: "outline", size: "lg" })}>
        กลับ
      </Link>
    </section>
  );
}
