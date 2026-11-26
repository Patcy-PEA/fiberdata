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
import { getCircuit, loadAssignDevices, type CircuitDetail } from "@/lib/bandwidth/load-circuits";
import { formatBaht } from "@/lib/billing";
import { formatDmyBE } from "@/lib/format";
import { loadOpenReservedPorts } from "@/lib/reservations/load";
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

function ContractCard({ c }: { c: CircuitDetail }) {
  const k = c.contract;
  const rows = [
    { label: "คู่สัญญา", value: <Link href={`/customers/${k.customerId}`} className="font-medium text-primary underline-offset-4 hover:underline">{k.companyName}</Link> },
    { label: "ฉบับที่ใช้", value: c.revisionNo > 0 ? `แก้ไขครั้งที่ ${c.revisionNo}` : "ฉบับเดิม" },
    { label: "ลงนามสัญญา", value: formatDmyBE(k.signedDate) },
    { label: "เริ่ม – สิ้นสุดสัญญา", value: `${formatDmyBE(k.startDate)} – ${formatDmyBE(k.endDate)}` },
    { label: `ระยะที่ ${c.phase.no} ของวงจรนี้`, value: `${formatDmyBE(c.phase.start)} – ${formatDmyBE(c.phase.end)}` },
  ];
  return (
    <section aria-labelledby="contract-title" className={card}>
      <Link
        href={`/contracts/${k.id}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-divider px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="min-w-0 flex-1 basis-48">
          <h2 id="contract-title" className="text-lg font-semibold text-primary">
            สัญญา {k.contractNo}
          </h2>
          <p className="text-sm text-ink-muted">กดเพื่อดูรายละเอียดสัญญาทั้งหมด</p>
        </div>
        <ContractStatusBadge status={k.status} />
      </Link>
      <dl className="grid gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label} className="min-w-0">
            <dt className="mb-1 text-sm text-ink-muted">{r.label}</dt>
            <dd className="break-words">{r.value}</dd>
          </div>
        ))}
        {c.note && (
          <div className="min-w-0 sm:col-span-2">
            <dt className="mb-1 text-sm text-ink-muted">หมายเหตุของรายการในสัญญา</dt>
            <dd className="break-words whitespace-pre-line">{c.note}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

async function CircuitContent({ params }: { params: PageProps<"/bandwidth/circuits/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [c, user] = await Promise.all([getCircuit(id), getCurrentUser()]);
  if (!c) notFound();
  // สิทธิ์ (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว
  const canEdit = user.role === "KBT" || user.role === "TECH";
  const [devices, formOptions, reserved] = canEdit ? await Promise.all([loadAssignDevices(), loadDeviceFormOptions(), loadOpenReservedPorts()]) : [[], null, []];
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
            {formOptions && <DeviceFormButton siteChoices={c.ends} defaultKind="ACCESS_SWITCH" options={formOptions} />}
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
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <CircuitPorts lineId={id} customerId={c.contract.customerId} ends={c.ends} ports={c.ports} devices={devices} reserved={reserved} canEdit={canEdit} />
          <ContractCard c={c} />
        </div>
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
