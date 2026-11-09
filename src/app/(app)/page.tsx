import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";

const item = navItem("/");

// TODO(ขั้นที่ 5): ตัวกรอง เดือน/ปี/เขต, KPI 5 ใบ, รายได้ตามบริการ, การใช้ core, ประวัติล่าสุด
export default function DashboardPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <section className="rounded-card border border-dashed border-input bg-card/70 px-8 py-14 text-center text-ink-muted">
        เนื้อหา Dashboard จะทำในขั้นที่ 5
      </section>
    </>
  );
}
