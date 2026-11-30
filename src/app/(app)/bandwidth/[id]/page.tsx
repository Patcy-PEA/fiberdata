import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { PortBar } from "@/components/bandwidth/port-tone";
import { RouteList } from "@/components/bandwidth/route-list";
import { ContractStatusBadge } from "@/components/customers/badges";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadDeviceFormOptions } from "@/lib/bandwidth/load";
import { getPoint, type Point } from "@/lib/bandwidth/load-points";
import { DEVICE_KIND_LABEL, deviceSummary } from "@/lib/bandwidth/standard";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "จุด Bandwidth · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/bandwidth"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> จุด Bandwidth ทั้งหมด
    </Link>
  );
}

function Stats({ p }: { p: Point }) {
  const c = p.counts;
  const stats = [
    { label: "อุปกรณ์", value: p.devices.length, unit: p.devices.length ? deviceSummary(p.devices) : "ตัว", dot: null },
    { label: "port ทั้งหมด", value: c.total, unit: `ใช้งาน ${c.total - c.free - c.reserved} · ว่าง ${c.free}`, dot: "bg-primary" },
    { label: "สัญญาที่ใช้จุดนี้", value: p.contracts.length, unit: "ฉบับ", dot: null },
    { label: "เส้นทางที่ปลายผูกจุดนี้", value: p.routes.length, unit: "เส้นทาง", dot: "bg-svc-bw" },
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
            {x.value} <span className="text-sm font-normal text-ink-muted">{x.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Devices({ p }: { p: Point }) {
  return (
    <section aria-labelledby="devices-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="devices-title" className="text-lg font-semibold">
          อุปกรณ์ในจุดนี้
        </h2>
        <p className="text-sm text-ink-muted">{p.devices.length ? `${p.devices.length} ตัว · กดอุปกรณ์เพื่อดู/กำหนดการใช้งานราย port` : "ยังไม่มีอุปกรณ์ Bandwidth — เพิ่มได้ด้วยปุ่ม “เพิ่มอุปกรณ์”"}</p>
      </div>
      {p.devices.length > 0 && (
        <ul className="divide-y divide-divider">
          {p.devices.map((d) => (
            <li key={d.id}>
              <Link
                href={`/bandwidth/devices/${d.id}`}
                className="flex items-center gap-3 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-semibold break-words text-primary">{d.name}</p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {DEVICE_KIND_LABEL[d.kind]} · {d.counts.total} port · ใช้งาน {d.counts.total - d.counts.free - d.counts.reserved} · ว่าง {d.counts.free}
                  </p>
                  <PortBar counts={d.counts} />
                  <p className="text-sm break-words text-ink-muted">{d.contractNos.length ? `สัญญา: ${d.contractNos.join(", ")}` : "ยังไม่มี port ที่ผูกกับสัญญา"}</p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Contracts({ p }: { p: Point }) {
  return (
    <section aria-labelledby="contracts-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="contracts-title" className="text-lg font-semibold">
          สัญญาที่ใช้จุดนี้
        </h2>
        <p className="text-sm text-ink-muted">{p.contracts.length ? `${p.contracts.length} ฉบับ${p.contracts.length > 1 ? " · ใช้จุดร่วมกัน" : ""}` : "ยังไม่มีสัญญา"}</p>
      </div>
      {p.contracts.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีสัญญาที่ใช้จุดนี้</p>
      ) : (
        <ul className="divide-y divide-divider">
          {p.contracts.map((k) => (
            <li key={k.id}>
              <Link
                href={`/contracts/${k.id}`}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-primary">
                    {k.contractNo}
                    {k.revisionNo > 0 && <span className="ml-2 text-sm font-normal text-ink-muted">แก้ไขครั้งที่ {k.revisionNo}</span>}
                  </p>
                  <p className="text-sm break-words text-ink-muted">{k.companyName}</p>
                </div>
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                  <ContractStatusBadge status={k.status} />
                  <p className="text-sm tabular-nums">
                    {k.routes > 0 && (
                      <>
                        <span className="text-ink-muted">เส้นทาง </span>
                        <span className="font-semibold text-primary">{k.routes}</span>
                      </>
                    )}
                    {k.routes > 0 && k.ports > 0 && <span className="text-ink-muted"> · </span>}
                    {k.ports > 0 && (
                      <>
                        <span className="text-ink-muted">port </span>
                        <span className="font-semibold text-primary">{k.ports}</span>
                      </>
                    )}
                    {k.routes === 0 && k.ports === 0 && <span className="text-ink-subtle">ไม่มีเส้นทาง/port ที่ผูกอยู่</span>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function PointContent({ params }: { params: PageProps<"/bandwidth/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [p, user] = await Promise.all([getPoint(id), getCurrentUser()]);
  if (!p) notFound();
  // สิทธิ์ (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว
  const canEdit = user.role === "KBT" || user.role === "TECH";
  const options = canEdit ? await loadDeviceFormOptions() : null;
  const description = ["จุด Bandwidth", p.region ? `${p.region.code} ${p.region.office}` : null, [p.province, p.district].filter(Boolean).join(" / ") || null].filter(Boolean).join(" · ");

  return (
    <>
      <BackLink />
      <PageHeader
        title={p.name}
        description={description}
        actions={
          <>
            <Link href={`/sites/${p.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <ExternalLink aria-hidden="true" /> หน้าสถานที่
            </Link>
            {options && <DeviceFormButton defaultSiteId={p.id} options={options} />}
          </>
        }
      />
      <div className="flex flex-col gap-5">
        <Stats p={p} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Devices p={p} />
          <Contracts p={p} />
        </div>
        {p.routes.length > 0 && <RouteList rows={p.routes} filtered={false} title="เส้นทางที่ต้นทางหรือปลายทางเป็นจุดนี้" />}
      </div>
    </>
  );
}

export default function PointPage({ params }: PageProps<"/bandwidth/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="จุด Bandwidth" />
          <DetailSkeleton />
        </>
      }
    >
      <PointContent params={params} />
    </Suspense>
  );
}
