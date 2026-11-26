import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnlyNotice } from "@/components/ducts/read-only";
import { RouteForm } from "@/components/ducts/route-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadSegmentFormOptions } from "@/lib/fiber/load";
import { createRoute } from "../actions";

export const metadata: Metadata = { title: "เพิ่มจุดท่อร้อยสาย · Fiber Data" };

async function NewRouteForm() {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return <ReadOnlyNotice />;
  return <RouteForm action={createRoute} cancelHref="/ducts" submitLabel="บันทึกจุด" options={await loadSegmentFormOptions()} />;
}

export default function NewRoutePage() {
  return (
    <>
      <PageHeader title="เพิ่มจุดท่อร้อยสาย" description="บันทึกชื่อจุด (ต้นทาง–ปลายทาง หรือจุดเดียว) ระยะทาง และจำนวนท่อใหญ่ — ระบบสร้างท่อย่อย 3 ท่อต่อท่อใหญ่ให้" />
      <Suspense>
        <NewRouteForm />
      </Suspense>
    </>
  );
}
