import { ChevronLeft, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { deleteDevice } from "@/app/(app)/bandwidth/actions";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { PortGrid } from "@/components/bandwidth/port-grid";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { ContractStatusBadge, RegionBadge } from "@/components/customers/badges";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { OpenReservationsSection } from "@/components/reservations/reservation-card";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import type { ContractStatus } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth";
import { getDevice, loadDeviceFormOptions, loadPortOptions, type DeviceDetail } from "@/lib/bandwidth/load";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import { reservationsOfDevice } from "@/lib/reservations/load";
import { canConfirm } from "@/lib/reservations/compute";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bandwidth · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink({ siteId, siteName = "จุด Bandwidth ทั้งหมด" }: { siteId?: string; siteName?: string }) {
  return (
    <Link
      href={siteId ? `/bandwidth/${siteId}` : "/bandwidth"}
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> {siteName}
    </Link>
  );
}

function Stats({ d }: { d: DeviceDetail }) {
  const c = d.counts;
  const stats = [
    { label: "port ทั้งหมด", value: c.total, dot: null },
    { label: "คู่สัญญา", value: c.customer, dot: "bg-primary" },
    { label: "ระบบงาน กฟภ. / อื่น ๆ", value: c.pea + c.other, dot: "bg-svc-wl" },
    { label: "จอง", value: c.reserved, dot: "bg-brand-purple" },
    { label: "ว่าง", value: c.free, dot: null },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((x) => (
        <div key={x.label} className={cn(card, "px-5 py-4")}>
          <dt className="mb-1 flex items-center gap-2 text-sm text-ink-muted">
            {x.dot && <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", x.dot)} />}
            {x.label}
          </dt>
          <dd className="text-2xl leading-tight font-semibold text-primary tabular-nums">
            {x.value} <span className="text-sm font-normal text-ink-muted">port</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** สัญญาที่มี port บนอุปกรณ์นี้ (จากการกำหนดผู้ใช้งาน port) */
function Contracts({ d }: { d: DeviceDetail }) {
  const rows = new Map<string, { id: string; contractNo: string; status: ContractStatus; company: string; ports: number[] }>();
  for (const p of d.ports) {
    if (!p.contract) continue;
    const r = rows.get(p.contract.id) ?? { ...p.contract, company: p.ownerCustomer?.companyName ?? "", ports: [] };
    r.ports.push(p.portNo);
    rows.set(p.contract.id, r);
  }
  const list = [...rows.values()];
  return (
    <section aria-labelledby="contracts-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="contracts-title" className="text-lg font-semibold">
          สัญญาที่ใช้อุปกรณ์นี้
        </h2>
        <p className="text-sm text-ink-muted">{list.length ? `${list.length} ฉบับ · จากการกำหนดผู้ใช้งาน port` : "ยังไม่มี port ที่ผูกกับสัญญา"}</p>
      </div>
      {list.length > 0 && (
        <ul className="divide-y divide-divider">
          {list.map((k) => (
            <li key={k.id}>
              <Link
                href={`/contracts/${k.id}`}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-semibold text-primary">{k.contractNo}</p>
                  <p className="text-sm break-words text-ink-muted">{k.company}</p>
                </div>
                <div className="flex flex-col items-end gap-1 text-right">
                  <ContractStatusBadge status={k.status} />
                  <p className="text-sm text-ink-muted tabular-nums">port {k.ports.join(", ")}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DeviceInfo({ d }: { d: DeviceDetail }) {
  const row = "min-w-0";
  return (
    <section aria-labelledby="info-title" className={cn(card, "px-5 py-5 sm:px-6")}>
      <h2 id="info-title" className="mb-4 text-lg font-semibold">
        ข้อมูลอุปกรณ์
      </h2>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div className={cn(row, "sm:col-span-2")}>
          <dt className="mb-1 text-sm text-ink-muted">สถานที่ติดตั้ง</dt>
          <dd>
            <Link href={`/sites/${d.site.id}`} className="font-medium break-words text-primary underline-offset-4 hover:underline">
              {d.site.name}
            </Link>
          </dd>
        </div>
        <div className={row}>
          <dt className="mb-1 text-sm text-ink-muted">ชนิด</dt>
          <dd>{DEVICE_KIND_LABEL[d.kind]}</dd>
        </div>
        <div className={row}>
          <dt className="mb-1 text-sm text-ink-muted">ชื่อการใช้งานแนะนำ</dt>
          <dd>{d.standard ? (d.kind === "ROUTER" ? `มาตรฐาน กฟภ. · ${d.atOffice ? "สำนักงานการไฟฟ้า" : "สถานีไฟฟ้า"}` : "มาตรฐาน กฟภ.") : <span className="text-ink-subtle">ไม่ใช้</span>}</dd>
        </div>
        <div className={row}>
          <dt className="mb-1 text-sm text-ink-muted">การไฟฟ้าเขต</dt>
          <dd>
            {d.site.region ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <RegionBadge region={d.site.region} /> {d.site.region.office}
              </span>
            ) : (
              <span className="text-ink-subtle">ยังไม่ระบุ</span>
            )}
          </dd>
        </div>
        <div className={row}>
          <dt className="mb-1 text-sm text-ink-muted">จังหวัด / อำเภอ</dt>
          <dd>{[d.site.province, d.site.district].filter(Boolean).join(" / ") || <span className="text-ink-subtle">ยังไม่ระบุ</span>}</dd>
        </div>
        {d.note && (
          <div className={cn(row, "sm:col-span-2")}>
            <dt className="mb-1 text-sm text-ink-muted">หมายเหตุ</dt>
            <dd className="break-words whitespace-pre-line">{d.note}</dd>
          </div>
        )}
      </dl>
      <p className="mt-5 border-t border-divider pt-3 text-sm text-ink-subtle">
        เพิ่มเมื่อ {formatDateTimeBE(d.createdAt)} · แก้ไขล่าสุด {formatDateTimeBE(d.updatedAt)}
      </p>
    </section>
  );
}

async function DeviceContent({ params }: { params: PageProps<"/bandwidth/devices/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [d, user, reservations] = await Promise.all([getDevice(id), getCurrentUser(), reservationsOfDevice(id)]);
  if (!d) notFound();
  // สิทธิ์ (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ (รวมการจอง spec §5.1) ผู้บริหารดูอย่างเดียว
  const canEdit = user.role === "KBT" || user.role === "TECH";
  const [formOptions, portOptions] = canEdit ? await Promise.all([loadDeviceFormOptions(), loadPortOptions()]) : [null, null];
  const customers = portOptions?.customers ?? [];
  const description = [DEVICE_KIND_LABEL[d.kind], d.site.name, d.site.region ? `${d.site.region.code} ${d.site.region.office}` : null].filter(Boolean).join(" · ");
  const held = d.counts.reserved;
  const used = d.ports.length - held;
  const blockedText = [used ? `port ที่ใช้งาน ${used} port` : "", held ? `port ที่จองไว้ ${held} port` : ""].filter(Boolean).join(" และ ");

  const actions = formOptions && (
    <>
      <ConfirmDelete
        action={deleteDevice.bind(null, d.id)}
        title={blockedText ? "ลบอุปกรณ์นี้ไม่ได้" : `ลบ ${d.name}?`}
        description={
          blockedText
            ? `ยังมี ${blockedText} — ${[used ? "ล้างการใช้งาน port" : "", held ? "ยกเลิกการจอง" : ""].filter(Boolean).join(" และ ")} ก่อนลบ`
            : "ลบอุปกรณ์ออกจากสถานที่ (port ทั้งหมดว่างอยู่)"
        }
        blocked={!!blockedText}
        trigger={
          <>
            <Trash2 aria-hidden="true" /> ลบ
          </>
        }
        triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
      />
      <DeviceFormButton
        deviceId={d.id}
        options={formOptions}
        initial={{ siteId: d.site.id, kind: d.kind, name: d.name, standard: d.standard, atOffice: d.atOffice, portCount: d.portCount, note: d.note }}
      />
    </>
  );

  return (
    <>
      <BackLink siteId={d.site.id} siteName={d.site.name} />
      <PageHeader title={d.name} description={description} actions={actions} />
      <div className="flex flex-col gap-5">
        <Stats d={d} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,1.3fr)]">
          <section aria-labelledby="ports-title" className={cn(card, "min-w-0 px-5 py-5 sm:px-6")}>
            <h2 id="ports-title" className="text-lg font-semibold">
              การใช้งาน port
            </h2>
            <p className="mb-4 text-sm text-ink-muted">{canEdit ? "กด port เพื่อกำหนดว่าใครใช้ (คู่สัญญา/สัญญา/เส้นทาง หรือระบบงาน กฟภ.) ย้าย หรือล้าง · จองหลาย port ได้จากปุ่มด้านขวา" : "กด port เพื่อดูผู้ใช้งาน"}</p>
            <PortGrid device={d} ports={d.ports} counts={d.counts} options={portOptions} canReserve={canEdit} customers={customers} />
            <div className="mt-5 flex flex-col gap-3 empty:hidden">
              <OpenReservationsSection rows={reservations} customers={customers} canEdit={canEdit} mayConfirm={canConfirm(user.role)} />
            </div>
          </section>
          <div className="flex min-w-0 flex-col gap-5">
            <Contracts d={d} />
            <DeviceInfo d={d} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function DevicePage({ params }: PageProps<"/bandwidth/devices/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="อุปกรณ์ Bandwidth" />
          <DetailSkeleton />
        </>
      }
    >
      <DeviceContent params={params} />
    </Suspense>
  );
}
