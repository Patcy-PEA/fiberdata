import { Sidebar } from "@/components/shell/sidebar";

/** App shell: sidebar ซ้าย + พื้นที่เนื้อหาขาว (max 1280, padding 24/36) — DESIGN.md: Layout */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background md:flex-row">
      <Sidebar />
      <main id="main" className="hero-bg min-w-0 flex-1 bg-surface">
        <div className="max-w-content px-4 pt-6 pb-16 sm:px-6 lg:px-9">{children}</div>
      </main>
    </div>
  );
}
