import { ChevronLeft, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { deleteRoute } from "@/app/(app)/bandwidth/actions";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { RouteFormButton } from "@/components/bandwidth/route-form";
import { UnpairedPorts } from "@/components/bandwidth/route-pairs";
import { RoutePorts } from "@/components/bandwidth/route-ports";
import { ContractStatusBadge, RegionBadge } from "@/components/customers/badges";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { HistoryCard } from "@/components/history/history-list";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadRouteHistory } from "@/lib/bandwidth/history";
import { loadDeviceFormOptions, loadPortOptions } from "@/lib/bandwidth/load";
import { pairPortText, routePairs } from "@/lib/bandwidth/pairs";
import { portState } from "@/lib/bandwidth/port-state";
import { pickableDevices } from "@/lib/bandwidth/route-devices";
import { getRoute, loadAssignDevices, loadRouteFormOptions, type RouteContract, type RouteDetail } from "@/lib/bandwidth/load-routes";
import { OpenReservationsSection } from "@/components/reservations/reservation-card";
import { canConfirm } from "@/lib/reservations/compute";
import { loadOpenReservedPorts, reservationsOfRoute } from "@/lib/reservations/load";
import { formatBaht } from "@/lib/billing";
import { formatDateTimeBE, formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "เส้นทาง Bandwidth · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/bandwidth"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> เส้นทาง Bandwidth ทั้งหมด
    </Link>
  );
}

const Empty = ({ children = "ยังไม่ระบุ" }: { children?: React.ReactNode }) => <span className="text-ink-subtle">{children}</span>;

function Info({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="mb-1 text-sm text-ink-muted">{label}</dt>
      <dd className="text-base break-words">{children}</dd>
    </div>
  );
}

const mbpsText = (k: RouteContract) => (k.mbps ? `${Number(k.mbps).toLocaleString("en-US", { maximumFractionDigits: 2 })} Mbps · ${k.circuitCount ?? 1} วงจร` : null);

/** ต้นทาง/ปลายทางที่ผูกสถานที่ในทะเบียน → ลิงก์ไปหน้าสถานที่; ยังไม่ผูก → บอกให้กดแก้ไขเพื่อเชื่อม */
function End({ name, site, canEdit }: { name: string; site: { id: string; name: string } | null; canEdit: boolean }) {
  if (site)
    return (
      <Link href={`/sites/${site.id}`} className="font-medium text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring">
        {site.name}
      </Link>
    );
  return (
    <>
      {name}
      <span className="mt-0.5 block text-sm text-ink-subtle">ยังไม่ผูกสถานที่{canEdit ? " — กดแก้ไขเพื่อเชื่อม" : ""}</span>
    </>
  );
}

function RouteInfo({ r, canEdit }: { r: RouteDetail; canEdit: boolean }) {
  return (
    <section aria-labelledby="info-title" className={cn(card, "px-5 py-5 sm:px-6")}>
      <h2 id="info-title" className="mb-4 text-lg font-semibold">
        ข้อมูลเส้นทาง
      </h2>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Info label={r.destination ? "ต้นทาง" : "จุด"} className={r.destination ? undefined : "sm:col-span-2"}>
          <End name={r.origin} site={r.originSite} canEdit={canEdit} />
        </Info>
        {r.destination && (
          <Info label="ปลายทาง">
            <End name={r.destination} site={r.destinationSite} canEdit={canEdit} />
          </Info>
        )}
        <Info label="เขต">{r.region ? <RegionBadge region={r.region} /> : <Empty />}</Info>
        <Info label="จังหวัด / อำเภอ">{r.province || r.district ? [r.province, r.district].filter(Boolean).join(" / ") : <Empty />}</Info>
        <Info label="หมายเหตุ" className="sm:col-span-2">
          {r.note ? <span className="whitespace-pre-line">{r.note}</span> : <Empty>—</Empty>}
        </Info>
      </dl>
      <p className="mt-5 border-t border-divider pt-3 text-sm text-ink-subtle">
        สร้างเมื่อ {formatDateTimeBE(r.createdAt)} · แก้ไขล่าสุด {formatDateTimeBE(r.updatedAt)}
      </p>
    </section>
  );
}

function Contracts({ rows }: { rows: RouteContract[] }) {
  return (
    <section aria-labelledby="contracts-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="contracts-title" className="text-lg font-semibold">
          สัญญาที่ใช้เส้นทางนี้
        </h2>
        <p className="text-sm text-ink-muted">{rows.length ? `${rows.length} ฉบับ${rows.length > 1 ? " · ใช้เส้นทางร่วมกัน" : ""}` : "ยังไม่มีสัญญา"}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีสัญญาที่ใช้เส้นทางนี้</p>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((k) => (
            <li key={k.id}>
              <Link
                href={`/contracts/${k.id}`}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-primary">
                    {k.contractNo}
                    <span className="ml-2 text-sm font-normal text-ink-muted">{k.revisionNo > 0 ? `แก้ไขครั้งที่ ${k.revisionNo}` : "ฉบับเดิม"}</span>
                  </p>
                  <p className="text-sm break-words text-ink-muted">{k.companyName}</p>
                  {k.sharedWith.length > 0 && <p className="mt-1 text-sm break-words text-ink-muted">ใช้ร่วมกับ {k.sharedWith.join(", ")}</p>}
                  <p className="mt-1 text-sm text-ink-muted tabular-nums">
                    ลงนาม {formatDmyBE(k.signedDate)} · เริ่ม–สิ้นสุด {formatDmyBE(k.startDate)} – {formatDmyBE(k.endDate)}
                  </p>
                </div>
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                  <ContractStatusBadge status={k.status} />
                  <p className="text-sm tabular-nums">
                    {mbpsText(k) ?? <Empty>—</Empty>}
                    <span className="block font-semibold text-primary">{formatBaht(k.monthly)} บาท/เดือน</span>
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

async function RouteContent({ params }: { params: PageProps<"/bandwidth/routes/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [r, user] = await Promise.all([getRoute(id), getCurrentUser()]);
  if (!r) notFound();
  // สิทธิ์ (ผู้ใช้ยืนยัน): กบท. และ กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว; เส้นทางที่ซ่อนไว้ดูอย่างเดียวเสมอ
  const canEdit = (user.role === "KBT" || user.role === "TECH") && !r.hidden;
  const [devices, deviceOptions, routeOptions, reserved, portOptions, history] = await Promise.all([
    loadAssignDevices(),
    canEdit ? loadDeviceFormOptions() : null,
    canEdit ? loadRouteFormOptions() : null,
    loadOpenReservedPorts(),
    canEdit ? loadPortOptions() : null,
    loadRouteHistory(
      r.id,
      r.ports.map((p) => p.id),
    ),
  ]);
  // อุปกรณ์ที่แสดงในตาราง port (ปลายเส้นทาง) — ใบจอง/กฟภ. ใช้งาน ของ port เหล่านั้นแสดงในหัวข้อ "การจองและการใช้งาน" เหมือนหน้าอุปกรณ์
  const shown = r.sitesLinked ? pickableDevices({ ends: r.ends, routePortDeviceIds: r.ports.map((p) => p.deviceId), all: devices, hasContracts: r.contracts.length > 0, canEdit }) : [];
  const reservations = await reservationsOfRoute(r.id, shown.map((d) => d.id));
  // ไม่ผูกสถานที่ (shown ว่าง) = เฉพาะ port ของเส้นทางนี้
  const used = (shown.length ? shown.flatMap((d) => d.ports.map((p) => ({ p, at: `${d.name} · port ${p.portNo}` }))) : r.ports.map((p) => ({ p, at: `${p.deviceName} · port ${p.portNo}` }))).map(({ p, at }) => ({ s: portState(p), name: p.owner, at, reservationId: (p as { reservation?: { id?: string } | null }).reservation?.id ?? null, contract: p.contractId && p.contractNo ? { id: p.contractId, no: p.contractNo } : null }));
  // บริษัทใช้งานก่อน แล้วท้ายสุด กฟภ. ใช้งาน (ผู้ใช้สั่ง)
  const peaUsers = [
    ...used.filter((u) => u.s === "CUSTOMER" || u.s === "OTHER").map((u) => ({ name: u.name, at: u.at, kind: "COMPANY" as const, contract: u.contract, reservationId: u.reservationId })),
    ...used.filter((u) => u.s === "PEA").map((u) => ({ name: u.name, at: u.at, reservationId: u.reservationId })),
  ];
    // port ของเส้นทางสองปลายที่ยังไม่ครบคู่ (จุดเดียวใช้ port เดียว ไม่จับคู่)
  const pairData = r.destination ? routePairs(r.ports, r.originSite?.id ?? null, r.destinationSite?.id ?? null) : null;
  // port คู่ของทุกเส้นทางบนอุปกรณ์ทั้งหมด (แผง port ของเส้นทางอื่นก็บอกว่าคู่กับ port ไหน)
  const partners: Record<string, string> = {};
  const byKey = new Map<string, { id: string; text: string; no: number }[]>();
  for (const d of devices) for (const p of d.ports) if (p.pairKey) byKey.set(p.pairKey, [...(byKey.get(p.pairKey) ?? []), { id: d.id, no: p.portNo, text: pairPortText({ siteName: d.siteName, deviceName: d.name, portNo: p.portNo }) }]);
  for (const g of byKey.values()) {
    if (g.length !== 2) continue;
    partners[`${g[0].id}:${g[0].no}`] = g[1].text;
    partners[`${g[1].id}:${g[1].no}`] = g[0].text;
  }
  const title = r.destination ? `${r.origin} → ${r.destination}` : `${r.origin} (จุดเดียว)`;
  const description = ["เส้นทาง Bandwidth", r.region ? `${r.region.code} ${r.region.office}` : null, r.province].filter(Boolean).join(" · ");
  const stats = [
    { label: "สัญญาที่ใช้", value: `${r.contracts.length}`, unit: "ฉบับ" },
    { label: "port ที่ใช้", value: `${r.portsUsed}`, unit: "port" },
    { label: "อุปกรณ์ที่ปลายเส้นทาง", value: `${r.devices}`, unit: "เครื่อง" },
  ];

  const actions = canEdit && deviceOptions && routeOptions && (
    <>
      <DeviceFormButton siteChoices={r.sitesLinked ? r.ends : undefined} defaultKind="ACCESS_SWITCH" options={deviceOptions} />
      <RouteFormButton
        routeId={r.id}
        initial={{ origin: r.origin, destination: r.destination, originSiteId: r.originSite?.id ?? null, destinationSiteId: r.destinationSite?.id ?? null, regionId: r.regionId, province: r.province, district: r.district, note: r.note }}
        options={routeOptions}
      />
      <ConfirmDelete
        action={deleteRoute.bind(null, r.id)}
        title={r.referenced ? "ซ่อนเส้นทางนี้?" : "ลบเส้นทางนี้?"}
        confirmLabel={r.referenced ? "ยืนยันซ่อน" : "ยืนยันลบ"}
        description={
          r.referenced
            ? "เส้นทางนี้ยังมีสัญญา/port อ้างอิงอยู่ จึงจะถูกซ่อนจากรายการ (ไม่ได้ลบจริง) — หน้าสัญญาและ port เดิมยังแสดงชื่อเส้นทางได้ และเพิ่มเส้นทางเดิมอีกครั้งเพื่อนำกลับมาใช้"
            : "ไม่มีสัญญา/port อ้างอิงเส้นทางนี้ จะลบออกจากทะเบียนจริง — ประวัติการแก้ไขยังอยู่ใน audit log"
        }
        trigger={
          <>
            <Trash2 aria-hidden="true" /> {r.referenced ? "ซ่อน" : "ลบ"}
          </>
        }
        triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
      />
    </>
  );

  return (
    <>
      <BackLink />
      <PageHeader title={title} description={description} actions={actions} />
      <div className="flex flex-col gap-5">
        {r.hidden && (
          <p role="status" className="rounded-card border border-danger/25 bg-danger/5 px-5 py-3.5 text-sm leading-relaxed">
            <span className="font-semibold text-danger">เส้นทางนี้ถูกซ่อน (ยังมีสัญญา/port อ้างอิงอยู่)</span> — แสดงไว้ให้ดูเท่านั้น เพิ่ม/แก้ไข port และอุปกรณ์ไม่ได้ · ถ้าต้องการใช้อีกให้เพิ่มเส้นทางเดิมจากหน้า “เส้นทาง Bandwidth”
          </p>
        )}
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((x) => (
            <div key={x.label} className={cn(card, "px-5 py-4")}>
              <dt className="mb-1 text-sm text-ink-muted">{x.label}</dt>
              <dd className="text-2xl leading-tight font-semibold text-primary tabular-nums">
                {x.value} <span className="text-sm font-normal whitespace-nowrap text-ink-muted">{x.unit}</span>
              </dd>
            </div>
          ))}
          <div className={cn(card, "px-5 py-4")}>
            <dt className="mb-1 text-sm text-ink-muted">เขต</dt>
            <dd className="text-xl leading-tight font-semibold">{r.region ? <RegionBadge region={r.region} /> : <Empty />}</dd>
          </div>
        </dl>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <RoutePorts routeId={r.id} routeName={r.destination ? `${r.origin} → ${r.destination}` : r.origin} ends={r.ends} ports={r.ports} devices={devices} contracts={r.contracts} reserved={reserved} customers={portOptions?.customers ?? []} canEdit={canEdit} partners={partners} sites={routeOptions?.sites ?? []} />
            {pairData && (
              <UnpairedPorts
                routeId={r.id}
                data={pairData}
                canEdit={canEdit}
                devicesA={shown.filter((d) => d.siteId === r.originSite?.id)}
                devicesZ={shown.filter((d) => d.siteId === r.destinationSite?.id)}
                endA={{ name: r.origin, siteId: r.originSite?.id ?? null }}
                endZ={{ name: r.destination ?? "", siteId: r.destinationSite?.id ?? null }}
                sites={routeOptions?.sites ?? []}
              />
            )}
            <div className="flex flex-col gap-3 empty:hidden">
              <OpenReservationsSection
                rows={reservations}
                customers={portOptions?.customers ?? []}
                canEdit={canEdit}
                mayConfirm={canConfirm(user.role)}
                viewerId={user.id}
                peaUsers={peaUsers}
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Contracts rows={r.contracts} />
            <RouteInfo r={r} canEdit={canEdit} />
            <HistoryCard items={history.map((e) => e.item)} preview={2} />
          </div>
        </div>
        <p className="text-sm text-ink-muted">ขนาดและค่าบริการมาจากสัญญา — แก้ไขที่หน้าสัญญา (เปลี่ยนแปลงเป็นฉบับแก้ไขใหม่) หน้านี้จัดการข้อมูลเส้นทางและ port บนอุปกรณ์</p>
      </div>
    </>
  );
}

export default function RoutePage({ params }: PageProps<"/bandwidth/routes/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="เส้นทาง Bandwidth" />
          <DetailSkeleton />
        </>
      }
    >
      <RouteContent params={params} />
    </Suspense>
  );
}
