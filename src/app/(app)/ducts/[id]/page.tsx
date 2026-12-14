import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RegionBadge } from "@/components/customers/badges";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { RentersList } from "@/components/ducts/renters-list";
import { SubductBar } from "@/components/ducts/subduct-bar";
import { CORE_DOT } from "@/components/fiber/core-tone";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { countSubducts } from "@/lib/ducts/compute";
import { loadRoute, type RouteDetail } from "@/lib/ducts/load";
import { formatKm } from "@/lib/fiber/compute";
import { cn } from "@/lib/utils";
import { attachRouteFile, deleteRoute, deleteRouteFile, updateRouteFile } from "../actions";

export const metadata: Metadata = { title: "จุดท่อร้อยสาย · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/ducts"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> ท่อร้อยสายทั้งหมด
    </Link>
  );
}

const Empty = ({ children = "ยังไม่ระบุ" }: { children?: React.ReactNode }) => <span className="text-ink-subtle">{children}</span>;

const countsOf = (r: RouteDetail) => countSubducts(r.mainDucts, r.renters.reduce((n, p) => n + p.count, 0));

function Stats({ r }: { r: RouteDetail }) {
  const c = countsOf(r);
  const stats = [
    { label: "ระยะทาง", value: formatKm(r.distanceKm), unit: "km", dot: null },
    { label: "ท่อย่อยทั้งหมด", value: `${c.total}`, unit: `ท่อย่อย (${r.mainDucts} ท่อใหญ่)`, dot: null },
    { label: "เช่าไปแล้ว", value: `${c.rented}`, unit: "ท่อย่อย", dot: CORE_DOT.IN_USE },
    { label: "คงเหลือ", value: `${c.free}`, unit: "ท่อย่อย", dot: cn(CORE_DOT.FREE, "ring-1 ring-ink-subtle/40") },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((x) => (
        <div key={x.label} className={cn(card, "px-5 py-4")}>
          <dt className="mb-1 flex items-center gap-2 text-sm text-ink-muted">
            {x.dot && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", x.dot)} />}
            {x.label}
          </dt>
          <dd className="text-2xl leading-tight font-semibold text-primary tabular-nums">
            {x.value} <span className="text-sm font-normal whitespace-nowrap text-ink-muted">{x.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Info({ r }: { r: RouteDetail }) {
  const rows: [string, React.ReactNode][] = [
    ["ต้นทาง / ชื่อจุด", <span key="o" className="break-words">{r.origin}</span>],
    ["ปลายทาง", r.destination ? <span key="d" className="break-words">{r.destination}</span> : <Empty>จุดเดียว</Empty>],
    ["เขต", r.region ? <RegionBadge key="r" region={r.region} /> : <Empty />],
    ["จังหวัด", r.province ?? <Empty />],
    ["อำเภอ", r.district ?? <Empty />],
    ["จำนวนท่อใหญ่", `${r.mainDucts} ท่อ`],
    ["หมายเหตุ", r.note ? <span key="n" className="break-words whitespace-pre-line">{r.note}</span> : <Empty />],
  ];
  return (
    <section aria-labelledby="info-title" className={cn(card, "px-5 py-5")}>
      <h2 id="info-title" className="mb-3 text-lg font-semibold">
        ข้อมูลจุด
      </h2>
      <dl className="divide-y divide-divider text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 py-2.5">
            <dt className="text-ink-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

async function RouteContent({ params }: { params: PageProps<"/ducts/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [r, user] = await Promise.all([loadRoute(id), getCurrentUser()]);
  if (!r) notFound();
  const canEdit = user.role === "KBT" || user.role === "TECH"; // ผู้บริหารดูอย่างเดียว
  const title = r.destination ? `${r.origin} → ${r.destination}` : r.origin;
  const description = [r.destination ? "ต้นทาง–ปลายทาง" : "จุดเดียว", `${r.mainDucts} ท่อใหญ่`, r.region ? `${r.region.code} ${r.region.office}` : null].filter(Boolean).join(" · ");
  const counts = countsOf(r);

  return (
    <>
      <BackLink />
      <PageHeader
        title={title}
        description={description}
        actions={
          canEdit && (
            <>
              <Link href={`/ducts/${r.id}/edit`} className={buttonVariants({ size: "lg" })}>
                <Pencil aria-hidden="true" /> แก้ไข
              </Link>
              <ConfirmDelete
                action={deleteRoute.bind(null, r.id)}
                title={r.lineItemCount > 0 || r.bookingCount > 0 ? "ยืนยันซ่อนจุดนี้?" : "ยืนยันลบจุดนี้?"}
                confirmLabel={r.lineItemCount > 0 || r.bookingCount > 0 ? "ยืนยันซ่อน" : "ยืนยันลบ"}
                pendingLabel={r.lineItemCount > 0 || r.bookingCount > 0 ? "กำลังซ่อน…" : "กำลังลบ…"}
                description={`${title}${r.lineItemCount > 0 || r.bookingCount > 0 ? " จะถูกซ่อนจากรายการและตัวเลือกในสัญญา แต่สัญญาเดิมที่เคยใช้ยังเปิดดูได้เป็นประวัติ" : " พร้อมท่อใหญ่และท่อย่อยจะถูกลบออกจากระบบ"} — ประวัติการลบจะถูกบันทึกไว้`}
                trigger={
                  <>
                    <Trash2 aria-hidden="true" /> {r.lineItemCount > 0 || r.bookingCount > 0 ? "ซ่อน" : "ลบ"}
                  </>
                }
                triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
              />
            </>
          )
        }
      />
      <div className="flex flex-col gap-5">
        <Stats r={r} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <section aria-labelledby="renters-title" className={cn(card, "flex min-w-0 flex-col gap-4 px-5 py-5 sm:px-6")}>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div>
                  <h2 id="renters-title" className="text-lg font-semibold">
                    ผู้เช่าท่อย่อย
                  </h2>
                  <p className="text-sm text-ink-muted">ท่อย่อยไม่มีเลขให้ระบุ — บอกแค่ว่าใครเช่ากี่ท่อย่อย ท่อย่อยใช้ร่วมกันได้หลายราย</p>
                </div>
                <SubductBar counts={counts} className="w-full max-w-48" />
              </div>
              <RentersList renters={r.renters} />
            </section>
            <SegmentFiles
              route={title}
              files={r.files}
              canEdit={canEdit}
              subject="จุดท่อ"
              actions={{ attach: attachRouteFile.bind(null, r.id), update: updateRouteFile.bind(null, r.id), remove: deleteRouteFile.bind(null, r.id) }}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Info r={r} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function RoutePage({ params }: PageProps<"/ducts/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="จุดท่อร้อยสาย" />
          <DetailSkeleton />
        </>
      }
    >
      <RouteContent params={params} />
    </Suspense>
  );
}
