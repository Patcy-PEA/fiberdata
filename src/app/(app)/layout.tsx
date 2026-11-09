import { MobileTopBar } from "@/components/shell/mobile-top-bar";
import { Sidebar } from "@/components/shell/sidebar";

/**
 * App shell (DESIGN.md: Layout)
 * จอ ≥ md: sidebar ซ้าย + พื้นที่เนื้อหาขาว (max 1280, padding 24/36)
 * จอ < md: แถบบน ☰ · โลโก้ · กระดิ่ง · ผู้ใช้
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background md:flex-row">
      {/* ข้ามไปเนื้อหาหลัก — แสดงเมื่อ focus ด้วยคีย์บอร์ด (WCAG 2.4.1) */}
      <a
        href="#main"
        className="sr-only z-[60] rounded-control bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-menu focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        ข้ามไปเนื้อหาหลัก
      </a>
      <MobileTopBar />
      <Sidebar />
      <main id="main" tabIndex={-1} className="hero-bg min-w-0 flex-1 bg-surface outline-none">
        <div className="max-w-content px-4 pt-6 pb-16 sm:px-6 lg:px-9">{children}</div>
      </main>
    </div>
  );
}
