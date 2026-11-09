import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractStatusBadge, CustomerStatusBadge, RegionBadge } from "@/components/customers/badges";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Contacts } from "@/components/customers/contacts";
import { DetailSkeleton } from "@/components/customers/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { sum } from "@/lib/billing";
import { getCurrentUser } from "@/lib/auth";
import { getCustomer, type ContractRow, type CustomerDetail, type SegmentRow } from "@/lib/customers/load";
import { GROUP_LABEL } from "@/lib/customers/labels";
import { formatTaxId } from "@/lib/customers/validate";
import { fmtBaht } from "@/lib/dashboard/format";
import { formatDateTimeBE, formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteCustomer } from "../actions";

export const metadata: Metadata = { title: "ลูกค้า · Fiber Data" };

const CABLE_LABEL: Record<string, string> = { ADSS: "ADSS", FIG8: "Fig-8", OPGW: "OPGW", SUBMARINE: "Submarine" };
const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/customers"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> ลูกค้าทั้งหมด
    </Link>
  );
}

function Info({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="mb-1 text-[13px] text-ink-muted">{label}</dt>
      <dd className="text-[15px] break-words">{children}</dd>
    </div>
  );
}

const Empty = ({ children = "ยังไม่ระบุ" }: { children?: React.ReactNode }) => <span className="text-ink-subtle">{children}</span>;

function CompanyInfo({ c }: { c: CustomerDetail }) {
  return (
    <section aria-labelledby="info-title" className={cn(card, "px-5 py-5 sm:px-6")}>
      <h2 id="info-title" className="mb-4 text-[17px] font-semibold">
        ข้อมูลบริษัท
      </h2>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="เลขประจำตัวผู้เสียภาษี">{c.taxId ? <span className="tabular-nums">{formatTaxId(c.taxId)}</span> : <Empty />}</Info>
        <Info label="กลุ่มลูกค้า">{c.customerGroup ? GROUP_LABEL[c.customerGroup] : <Empty />}</Info>
        <Info label="สถานะ">
          <CustomerStatusBadge status={c.status} />
        </Info>
        <Info label="เขตที่ใช้บริการ">
          {c.regions.length ? (
            <span className="flex flex-wrap gap-1">
              {c.regions.map((r) => (
                <RegionBadge key={r.code} region={r} />
              ))}
            </span>
          ) : (
            <Empty>—</Empty>
          )}
        </Info>
        <Info label="ที่อยู่" className="sm:col-span-2 lg:col-span-4">
          {c.address ? <span className="whitespace-pre-line">{c.address}</span> : <Empty />}
        </Info>
      </dl>
      <p className="mt-5 border-t border-divider pt-3 text-[13px] text-ink-subtle">
        สร้างเมื่อ {formatDateTimeBE(c.createdAt)} · แก้ไขล่าสุด {formatDateTimeBE(c.updatedAt)}
      </p>
    </section>
  );
}

function Stats({ c }: { c: CustomerDetail }) {
  const active = c.contracts.filter((k) => k.status === "ACTIVE");
  const monthly = sum(active.map((k) => k.monthlyTotal ?? "0"));
  const stats = [
    { label: "สัญญาที่ใช้งาน", value: `${active.length}`, unit: c.contracts.length > active.length ? `จาก ${c.contracts.length} ฉบับ` : "ฉบับ" },
    { label: "ค่าบริการรวม", value: fmtBaht(monthly), unit: "/เดือน" },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {stats.map((s) => (
        <div key={s.label} className={cn(card, "px-5 py-4")}>
          <p className="mb-1 text-[13px] text-ink-muted">{s.label}</p>
          <p className="text-[22px] leading-tight font-semibold text-primary">
            {s.value} <span className="text-sm font-normal whitespace-nowrap text-ink-muted">{s.unit}</span>
          </p>
        </div>
      ))}
      {/* เขต/จังหวัด: จากช่วงสาย Fiber ในสัญญาของลูกค้า (ข้อมูลลูกค้าไม่มีเขตโดยตรง และที่อยู่มักเป็นสำนักงานใหญ่) */}
      <div className={cn(card, "px-5 py-4")}>
        {c.regions.length || c.provinces.length ? (
          <dl className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <dt className="w-12 shrink-0 text-[13px] text-ink-muted">เขต</dt>
              <dd className="flex flex-wrap gap-1">
                {c.regions.length ? c.regions.map((r) => <RegionBadge key={r.code} region={r} />) : <span className="text-sm text-ink-subtle">—</span>}
              </dd>
            </div>
            <div className="flex items-baseline gap-3">
              <dt className="w-12 shrink-0 text-[13px] text-ink-muted">จังหวัด</dt>
              <dd className="text-[17px] leading-tight font-semibold text-primary">
                {c.provinces.length ? c.provinces.join(", ") : <span className="text-sm font-normal text-ink-subtle">—</span>}
              </dd>
            </div>
          </dl>
        ) : (
          <>
            <p className="mb-1 text-[13px] text-ink-muted">เขต / จังหวัด</p>
            <p className="text-sm text-ink-subtle">ยังไม่มีเส้นทาง Fiber ในสัญญา</p>
          </>
        )}
      </div>
    </div>
  );
}

function Contracts({ rows, companyName }: { rows: ContractRow[]; companyName: string }) {
  return (
    <section aria-labelledby="contracts-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="contracts-title" className="text-[17px] font-semibold">
          สัญญา
        </h2>
        <p className="text-[13px] text-ink-muted">{rows.length ? `${rows.length} ฉบับ · ค่าบริการ ณ วันนี้ ไม่รวม VAT` : "ยังไม่มีสัญญา"}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ลูกค้ารายนี้ยังไม่มีสัญญาในระบบ</p>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((k) => (
            <li key={k.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold text-primary">
                  {k.contractNo}
                  {k.revisionNo > 0 && <span className="ml-2 text-[13px] font-normal text-ink-muted">แก้ไขครั้งที่ {k.revisionNo}</span>}
                </p>
                <p className="truncate text-[13px] text-ink-muted">{companyName}</p>
                <p className="mt-1 text-[13px] text-ink-muted tabular-nums">
                  {k.startDate ? `${formatDmyBE(k.startDate)} – ${formatDmyBE(k.endDate)}` : k.endDate ? `สิ้นสุด ${formatDmyBE(k.endDate)}` : "ยังไม่ระบุระยะเวลาสัญญา"}
                </p>
              </div>
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                <ContractStatusBadge status={k.status} />
                <p className="text-sm">
                  {k.monthlyTotal ? (
                    <>
                      <span className="font-semibold text-primary">{fmtBaht(k.monthlyTotal)}</span>
                      <span className="text-ink-muted">/เดือน</span>
                    </>
                  ) : (
                    <Empty>ยังไม่มีรายการบริการ</Empty>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Routes({ rows }: { rows: SegmentRow[] }) {
  return (
    <section aria-labelledby="routes-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="routes-title" className="text-[17px] font-semibold">
          เส้นทาง Fiber ที่ใช้
        </h2>
        <p className="text-[13px] text-ink-muted">ช่วงสายตามรายการบริการของสัญญา (ฉบับแก้ไขล่าสุด)</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีเส้นทาง Fiber ที่ผูกกับสัญญาของลูกค้ารายนี้</p>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-medium break-words">
                  {s.nodeA} <span className="text-ink-subtle">→</span> {s.nodeB}
                </p>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {[s.cableType && CABLE_LABEL[s.cableType], `${Number(s.distanceKm).toLocaleString("en-US", { maximumFractionDigits: 3 })} km`, s.contractNos.join(", ")]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                {s.region && <RegionBadge region={s.region} />}
                <p className="text-sm tabular-nums">
                  {s.cores ? (
                    <>
                      <span className="font-semibold text-primary">{s.cores}</span>
                      <span className="text-ink-muted"> / {s.totalCores} core</span>
                    </>
                  ) : (
                    <span className="text-ink-muted">{s.totalCores} core</span>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function CustomerContent({ params }: { params: PageProps<"/customers/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [c, user] = await Promise.all([getCustomer(id), getCurrentUser()]);
  if (!c) notFound();
  const canEdit = user.role === "KBT";

  const actions = canEdit && (
    <div className="flex gap-2">
      <Link href={`/customers/${c.id}/edit`} className={buttonVariants({ variant: "outline", size: "lg" })}>
        <Pencil aria-hidden="true" /> แก้ไข
      </Link>
      <ConfirmDelete
        action={deleteCustomer.bind(null, c.id)}
        blocked={!c.deletable}
        title={c.deletable ? "ลบลูกค้ารายนี้?" : "ลบลูกค้ารายนี้ไม่ได้"}
        description={
          c.deletable
            ? `ลบ ${c.companyName} และผู้ประสานงานทั้งหมด — ประวัติการลบจะถูกบันทึกไว้`
            : "ลูกค้ารายนี้มีสัญญา การจองท่อ หรือเอกสารผูกอยู่ จึงลบไม่ได้ — ถ้าเลิกใช้บริการแล้วให้แก้ไขสถานะเป็น “ยกเลิกสัญญา”"
        }
        triggerLabel="ลบลูกค้า"
        triggerClassName={cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "text-danger hover:bg-danger/5 hover:text-danger")}
        trigger={<Trash2 aria-hidden="true" />}
      />
    </div>
  );

  return (
    <>
      <BackLink />
      <PageHeader title={c.companyName} description={c.customerGroup ? `ลูกค้ากลุ่ม ${GROUP_LABEL[c.customerGroup]}` : "ข้อมูลบริษัท ผู้ประสานงาน สัญญา และเส้นทางที่ใช้"} actions={actions} />
      <div className="flex flex-col gap-5">
        <Stats c={c} />
        <CompanyInfo c={c} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <Contracts rows={c.contracts} companyName={c.companyName} />
            <Routes rows={c.segments} />
          </div>
          <Contacts customerId={c.id} customerName={c.companyName} contacts={c.contacts} canEdit={canEdit} />
        </div>
      </div>
    </>
  );
}

export default function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="ลูกค้า" />
          <DetailSkeleton />
        </>
      }
    >
      <CustomerContent params={params} />
    </Suspense>
  );
}
