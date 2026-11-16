import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnlyNotice } from "@/components/fiber/read-only";
import { SegmentForm } from "@/components/fiber/segment-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadSegmentFormOptions } from "@/lib/fiber/load";
import { createSegment } from "../actions";

export const metadata: Metadata = { title: "เพิ่มเส้นทาง · Fiber Data" };

async function NewSegmentForm() {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnlyNotice />;
  return <SegmentForm action={createSegment} cancelHref="/fiber" submitLabel="บันทึกเส้นทาง" options={await loadSegmentFormOptions()} />;
}

export default function NewSegmentPage() {
  return (
    <>
      <PageHeader title="เพิ่มเส้นทาง" description="บันทึกต้นทาง–ปลายทาง ชนิดสาย และจำนวน core — ระบบสร้าง core ว่างให้ครบตามจำนวน" />
      <Suspense>
        <NewSegmentForm />
      </Suspense>
    </>
  );
}
