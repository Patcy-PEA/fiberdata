import { ChevronLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { CircuitPorts } from "@/components/bandwidth/circuit-ports";
import { ContractStatusBadge, RegionBadge } from "@/components/customers/badges";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadDeviceFormOptions } from "@/lib/bandwidth/load";
import { getCircuit, loadAssignDevices } from "@/lib/bandwidth/load-circuits";
import { formatBaht } from "@/lib/billing";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "วงจร Bandwidth · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/bandwidth"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> วงจร Bandwidth ทั้งหมด
    </Link>
  );
}

async function CircuitContent({ params }: { params: PageProps<"/bandwidth/circuits/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [c, user] = await Promise.all([getCircuit(id), getCurrentUser()]);
  if (!c) notFound();
  // สิทธิ์ (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว
  const canEdit = user.role === "KBT" || user.role === "TECH";
  const [devices, formOptions] = canEdit ? await Promise.all([loadAssignDevices(), loadDeviceFormOptions()]) : [[], null];
  const route = c.destination ? `${c.origin} → ${c.destination}` : `${c.origin} (จุดเดียว)`;
  const mbps = c.mbps ? `${Number(c.mbps).toLocaleString("en-US", { maximumFractionDigits: 2 })} Mbps${(c.circuitCount ?? 1) > 1 ? ` × ${c.circuitCount} วงจร` : ""}` : "—";
  const info = [
    { label: "ขนาด", value: mbps },
    { label: "ค่าบริการ", value: `${formatBaht(c.monthly)} บาท/เดือน` },
    { label: "port ที่ใช้", value: `${c.ports.length} port` },
  ];

  return (
    <>
      <BackLink />
      <PageHeader
        title={route}
        description={`วงจร Bandwidth · สัญญา ${c.contract.contractNo}${c.revisionNo > 0 ? ` (แก้ไขครั้งที่ ${c.revisionNo})` : ""} · ${c.contract.companyName}`}
        actions={
          <>
            {c.pointId && (
              <Link href={`/bandwidth/${c.pointId}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                <ExternalLink aria-hidden="true" /> หน้าจุด
              </Link>
            )}
            <Link href={`/contracts/${c.contract.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <ExternalLink aria-hidden="true" /> หน้าสัญญา
            </Link>
            {formOptions && <DeviceFormButton defaultSiteId={c.pointId ?? undefined} options={formOptions} />}
          </>
        }
      />
      <div className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {info.map((x) => (
            <div key={x.label} className={cn(card, "px-5 py-4")}>
              <dt className="mb-1 text-sm text-ink-muted">{x.label}</dt>
              <dd className="text-xl leading-tight font-semibold text-primary tabular-nums">{x.value}</dd>
            </div>
          ))}
          <div className={cn(card, "px-5 py-4")}>
            <dt className="mb-1 text-sm text-ink-muted">สัญญา</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <ContractStatusBadge status={c.contract.status} />
              {c.region && <RegionBadge region={c.region} />}
            </dd>
          </div>
        </dl>
        <CircuitPorts lineId={id} ports={c.ports} devices={devices} canEdit={canEdit} />
        <p className="text-sm text-ink-muted">ต้นทาง/ปลายทาง ขนาด และค่าบริการมาจากสัญญา — แก้ไขที่หน้าสัญญา (เปลี่ยนแปลงเป็นฉบับแก้ไขใหม่) หน้านี้จัดการเฉพาะ port บนอุปกรณ์</p>
      </div>
    </>
  );
}

export default function CircuitPage({ params }: PageProps<"/bandwidth/circuits/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="วงจร Bandwidth" />
          <DetailSkeleton />
        </>
      }
    >
      <CircuitContent params={params} />
    </Suspense>
  );
}
