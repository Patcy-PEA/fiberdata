import { ChevronLeft, Pencil } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DisplayStatusBadge } from "@/components/contracts/badges";
import { card } from "@/components/contracts/detail/bits";
import { ContractInfo, Party, Segments } from "@/components/contracts/detail/overview";
import { Documents, Guarantee, History } from "@/components/contracts/detail/records";
import { Revisions } from "@/components/contracts/detail/revisions";
import { Schedule } from "@/components/contracts/detail/schedule";
import { Services } from "@/components/contracts/detail/services";
import { TabNav, toTab } from "@/components/contracts/detail/tabs";
import { ContractDetailSkeleton } from "@/components/contracts/skeleton";
import { RegionBadge } from "@/components/customers/badges";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { contractSchedule, monthsLabel } from "@/lib/contracts/detail";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { getContract, type ContractDetail } from "@/lib/contracts/load-detail";
import { fmtShortTh } from "@/lib/dashboard/format";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "สัญญา · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

function BackLink() {
  return (
    <Link
      href="/contracts"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> สัญญาทั้งหมด
    </Link>
  );
}

/** แยกตัวเลขกับหน่วยจาก fmtShortTh ("2.53 ล้านบาท" / "94,219.80 บาท") เพื่อแสดงหน่วยตัวเล็ก */
function short(v: { toString(): string }) {
  const m = fmtShortTh(v).match(/^(.*) (ล้านบาท|บาท)$/)!;
  return { value: m[1], unit: m[2] };
}

function monthsBetweenIso(a: string, b: string) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.max(0, (by - ay) * 12 + (bm - am) - (bd < ad ? 1 : 0));
}

function Stats({ c, total, today }: { c: ContractDetail; total: string | null; today: string }) {
  const monthly = c.monthlyTotal ? short(c.monthlyTotal) : null;
  const value = total ? short(total) : null;
  const guarantee = c.guaranteeAmount ? short(c.guaranteeAmount) : null;
  const remain =
    c.displayStatus === "ACTIVE" || c.displayStatus === "EXPIRING"
      ? c.endDate
        ? c.daysLeft !== null && c.daysLeft <= 90
          ? { value: `${c.daysLeft}`, unit: "วัน" }
          : { value: monthsLabel(monthsBetweenIso(today, c.endDate)), unit: "" }
        : null
      : null;

  const stats = [
    { label: "ค่าบริการ ณ วันนี้", v: monthly && { ...monthly, unit: `${monthly.unit}/เดือน` }, sub: "ไม่รวม VAT" },
    { label: "มูลค่าทั้งสัญญา", v: value, sub: "ตามตารางค่าบริการ" },
    { label: "หลักประกัน", v: guarantee, sub: c.guaranteeType ? GUARANTEE_TYPE_LABEL[c.guaranteeType] : "ไม่ระบุประเภท" },
    { label: "ระยะเวลาคงเหลือ", v: remain, sub: c.endDate ? `สิ้นสุด ${formatDmyBE(c.endDate)}` : "ไม่ระบุวันสิ้นสุด" },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className={cn(card, "px-5 py-4")}>
          <p className="mb-1 text-sm text-ink-muted">{s.label}</p>
          {s.v ? (
            <p className="text-2xl leading-tight font-semibold text-primary tabular-nums">
              {s.v.value} {s.v.unit && <span className="text-sm font-normal whitespace-nowrap text-ink-muted">{s.v.unit}</span>}
            </p>
          ) : (
            <p className="text-2xl leading-tight font-semibold text-ink-subtle">—</p>
          )}
          <p className="mt-1 text-xs text-ink-muted tabular-nums">{s.sub}</p>
        </div>
      ))}
    </div>
  );
}

async function ContractContent({ params, searchParams }: PageProps<"/contracts/[id]">) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [c, user] = await Promise.all([getContract(id), getCurrentUser()]);
  if (!c) notFound();
  const canRevise = user.role === "KBT" && c.status !== "CANCELLED";

  const tab = toTab(one(sp.tab));
  const today = todayIso();
  const schedule = contractSchedule(
    c.revisions.map((r) => ({
      revisionNo: r.revisionNo,
      phases: r.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: p.effectiveStart, effectiveEnd: p.effectiveEnd, monthlyTotal: p.monthlyTotal })),
    })),
  );
  const scheduleTotal = schedule.months ? schedule.total.toFixed(2) : null;
  const revParam = Number(one(sp.rev));
  const rev = c.revisions.find((r) => r.revisionNo === revParam) ?? c.revisions[0];
  const latest = c.revisions[0];

  return (
    <>
      <BackLink />
      <PageHeader
        title={c.contractNo}
        description={c.customer.companyName}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/customers/${c.customer.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              ดูข้อมูลลูกค้า
            </Link>
            {canRevise && (
              <Link href={`/contracts/${c.id}/revise`} className={buttonVariants({ size: "lg" })}>
                <Pencil aria-hidden="true" /> แก้ไขสัญญา
              </Link>
            )}
          </div>
        }
      />
      <div className="flex flex-col gap-5">
        <div className="-mt-4 flex flex-wrap items-center gap-2 px-1.5">
          <DisplayStatusBadge status={c.displayStatus} />
          {c.regions.map((r) => (
            <RegionBadge key={r.code} region={r} />
          ))}
          {latest && latest.revisionNo > 0 && <span className="text-sm text-ink-muted">แก้ไขล่าสุดครั้งที่ {latest.revisionNo}</span>}
          {c.startDate && c.endDate && (
            <span className="text-sm text-ink-muted tabular-nums">
              · {formatDmyBE(c.startDate)} – {formatDmyBE(c.endDate)}
            </span>
          )}
        </div>

        <Stats c={c} total={scheduleTotal} today={today} />

        <TabNav
          id={c.id}
          active={tab}
          counts={{ revisions: c.revisions.length, documents: c.documents.length || undefined, history: c.history.length || undefined }}
        />

        {tab === "overview" && (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-5">
              <ContractInfo c={c} />
              <Segments rows={c.segments} />
            </div>
            <Party c={c} />
          </div>
        )}
        {tab === "services" && <Services contractId={c.id} revisions={c.revisions} rev={rev} />}
        {tab === "revisions" && <Revisions contractId={c.id} revisions={c.revisions} />}
        {tab === "schedule" && <Schedule s={schedule} thisMonth={today.slice(0, 7)} recordedTotal={latest?.totalContractValue ?? null} />}
        {tab === "guarantee" && <Guarantee c={c} scheduleTotal={scheduleTotal} />}
        {tab === "documents" && <Documents rows={c.documents} />}
        {tab === "history" && <History rows={c.history} />}
      </div>
    </>
  );
}

export default function ContractPage(props: PageProps<"/contracts/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="สัญญา" />
          <ContractDetailSkeleton />
        </>
      }
    >
      <ContractContent {...props} />
    </Suspense>
  );
}
