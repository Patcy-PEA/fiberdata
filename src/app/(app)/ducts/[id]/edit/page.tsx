import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnlyNotice } from "@/components/ducts/read-only";
import { RouteForm } from "@/components/ducts/route-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadRoute } from "@/lib/ducts/load";
import { loadSegmentFormOptions } from "@/lib/fiber/load";
import { updateRoute } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขจุดท่อร้อยสาย · Fiber Data" };

async function EditRoute({ params }: { params: PageProps<"/ducts/[id]/edit">["params"] }) {
  await connection();
  const { id } = await params;
  const [r, user, options] = await Promise.all([loadRoute(id), getCurrentUser(), loadSegmentFormOptions()]);
  if (!r) notFound();
  const back = `/ducts/${r.id}`;

  return (
    <>
      <PageHeader title="แก้ไขข้อมูลจุดท่อร้อยสาย" description={r.destination ? `${r.origin} → ${r.destination}` : r.origin} />
      {user.role === "KBT" || user.role === "TECH" ? (
        <RouteForm
          action={updateRoute.bind(null, r.id)}
          initial={{ origin: r.origin, destination: r.destination, distanceKm: r.distanceKm, mainDucts: r.mainDucts, regionId: r.regionId, province: r.province, district: r.district, note: r.note }}
          cancelHref={back}
          submitLabel="บันทึกการแก้ไข"
          options={options}
        />
      ) : (
        <ReadOnlyNotice backHref={back} />
      )}
    </>
  );
}

export default function EditRoutePage({ params }: PageProps<"/ducts/[id]/edit">) {
  return (
    <Suspense fallback={<PageHeader title="แก้ไขข้อมูลจุดท่อร้อยสาย" />}>
      <EditRoute params={params} />
    </Suspense>
  );
}
