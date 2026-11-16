import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnlyNotice } from "@/components/fiber/read-only";
import { SegmentForm } from "@/components/fiber/segment-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadSegmentFormOptions } from "@/lib/fiber/load";
import { updateSegment } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขเส้นทาง · Fiber Data" };

async function EditSegment({ params }: { params: PageProps<"/fiber/[id]/edit">["params"] }) {
  await connection();
  const { id } = await params;
  const [s, user, options] = await Promise.all([
    db.fiberSegment.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, nodeA: true, nodeB: true, cableType: true, fiberStandard: true, totalCores: true, distanceKm: true, regionId: true, province: true, district: true, note: true },
    }),
    getCurrentUser(),
    loadSegmentFormOptions(),
  ]);
  if (!s) notFound();
  const back = `/fiber/${s.id}`;

  return (
    <>
      <PageHeader title="แก้ไขข้อมูลเส้นทาง" description={`${s.nodeA} → ${s.nodeB}`} />
      {user.role === "KBT" ? (
        <SegmentForm action={updateSegment.bind(null, s.id)} initial={{ ...s, distanceKm: s.distanceKm.toString() }} cancelHref={back} submitLabel="บันทึกการแก้ไข" options={options} />
      ) : (
        <ReadOnlyNotice backHref={back} />
      )}
    </>
  );
}

export default function EditSegmentPage({ params }: PageProps<"/fiber/[id]/edit">) {
  return (
    <Suspense fallback={<PageHeader title="แก้ไขข้อมูลเส้นทาง" />}>
      <EditSegment params={params} />
    </Suspense>
  );
}
