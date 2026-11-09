import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NavIcon } from "./nav-icon";

/** หน้าที่ยังไม่ได้ทำ — ตามต้นแบบ "หน้า... กำลังออกแบบ" */
export function ComingSoon({ label, icon }: { label: string; icon: string }) {
  return (
    <section className="mx-auto mt-6 max-w-[640px] rounded-card border border-border bg-card px-8 py-14 text-center shadow-card">
      <div className="mx-auto mb-[18px] flex size-14 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
        <NavIcon d={icon} size={26} />
      </div>
      <h2 className="mb-2 text-[22px] font-semibold">
        หน้า{/^[A-Za-z]/.test(label) ? " " : ""}
        {label} กำลังพัฒนา
      </h2>
      <p className="mb-6 text-[15px] leading-relaxed text-ink-muted">
        หน้านี้อยู่ในแผนงานขั้นถัดไปของระบบ Fiber Data
        <br />
        กลับไปที่ Dashboard เพื่อดูภาพรวมได้
      </p>
      <Link href="/" className={cn(buttonVariants({ size: "lg" }))}>
        กลับไปที่ Dashboard
      </Link>
    </section>
  );
}
