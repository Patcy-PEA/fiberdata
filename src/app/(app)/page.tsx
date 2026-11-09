import { connection } from "next/server";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard/dashboard";
import { DashboardSkeleton } from "@/components/dashboard/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { loadDashboard } from "@/lib/dashboard/load";

const item = navItem("/");

const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) ? n : undefined;
};

async function DashboardContent({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request (ใช้วันที่ปัจจุบัน + ฐานข้อมูล)
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const p = one(sp.p);
  const view = await loadDashboard({
    year: num(sp.y),
    month: num(sp.m),
    region: one(sp.r) ?? null,
    period: p === "range" || p === "year" ? p : "month",
    from: num(sp.f),
    regionCard: one(sp.rc) ?? null,
  });
  return <Dashboard view={view} />;
}

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
