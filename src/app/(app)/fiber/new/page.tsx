import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnlyNotice } from "@/components/fiber/read-only";
import { SegmentForm } from "@/components/fiber/segment-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadSegmentFormOptions } from "@/lib/fiber/load";
import { createSegment } from "../actions";

export const metadata: Metadata = { title: "เพิ่มช่วงสาย · Fiber Data" };

async function NewSegmentForm() {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnlyNotice />;
  return <SegmentForm action={createSegment} cancelHref="/fiber" submitLabel="บันทึกช่วงสาย" options={await loadSegmentFormOptions()} />;
}

export default function NewSegmentPage() {
  return (
    <>
      <PageHeader title="เพิ่มช่วงสาย" description="บันทึกต้นทาง–ปลายทาง ชนิดสาย และจำนวน core — ระบบสร้าง core ว่างให้ครบตามจำนวน" />
      <Suspense>
        <NewSegmentForm />
      </Suspense>
    </>
  );
}
