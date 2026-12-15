import { ChevronLeft, ExternalLink, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteDevicesCard } from "@/components/bandwidth/site-devices-card";
import { ContractStatusBadge, RegionBadge } from "@/components/customers/badges";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { AssetsCard } from "@/components/sites/assets-card";
import { DuplicatesCard } from "@/components/sites/duplicates-card";
import { MaintenanceCard } from "@/components/sites/maintenance-card";
import { SiteFormButton } from "@/components/sites/site-form";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { deleteSite } from "../actions";
import { HistoryCard } from "@/components/history/history-list";
import { loadSiteDevices } from "@/lib/bandwidth/load";
import { loadHistory } from "@/lib/history/load";
import { formatBaht } from "@/lib/billing";
import {  } from "@/lib/format";
import { getSite, loadSiteFormOptions, type SiteContract, type SiteDetail } from "@/lib/sites/load";
import { mapFieldValue, mapLink } from "@/lib/sites/validate";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "สถานที่ · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

function BackLink() {
  return (
    <Link
      href="/sites"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> สถานที่ทั้งหมด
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

function Stats({ s }: { s: SiteDetail }) {
  const active = s.contracts.filter((c) => c.status === "ACTIVE");
  const files = s.maintenanceFiles.length + s.assets.reduce((n, a) => n + a.files.length, 0);
  const current = s.contracts.filter((c) => c.current).length;
  const stats = [
    { label: "สัญญาที่ใช้สถานที่นี้", value: `${current}`, unit: s.contracts.length > current ? `ฉบับ · เคยใช้ ${s.contracts.length - current}` : "ฉบับ", dot: null },
    { label: "ตู้ที่เช่าตามสัญญา", value: fmt(active.reduce((n, c) => n + c.cabinets, 0)), unit: "ตู้", dot: "bg-svc-site" },
    { label: "ทรัพย์สิน / อุปกรณ์", value: `${s.assets.length}`, unit: "รายการ", dot: null },
    { label: "ไฟล์แนบ", value: `${files}`, unit: "ไฟล์", dot: null },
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

function Contracts({ rows }: { rows: SiteContract[] }) {
  return (
    <section aria-labelledby="contracts-title" className={card}>
      <div className="border-b border-divider px-5 py-4">
        <h2 id="contracts-title" className="text-lg font-semibold">
          สัญญาที่ใช้สถานที่นี้
        </h2>
        <p className="text-sm text-ink-muted">{rows.length ? `${rows.filter((r) => r.current).length} ฉบับ · จากรายการบริการ “สถานที่” ในสัญญา` : "ยังไม่มีสัญญา"}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">ยังไม่มีสัญญาที่ใช้สถานที่นี้</p>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((k) => (
            <li key={k.contractId}>
              <Link
                href={`/contracts/${k.contractId}`}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-primary">
                    {k.contractNo}
                    {k.current && k.revisionNo > 0 && <span className="ml-2 text-sm font-normal text-ink-muted">แก้ไขครั้งที่ {k.revisionNo}</span>}
                  </p>
                  <p className="text-sm break-words text-ink-muted">{k.companyName}</p>
                </div>
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                  <ContractStatusBadge status={k.status} />
                  <p className="text-sm tabular-nums">
                    {!k.current ? (
                      <Empty>{k.revisionNo > 0 ? `เคยใช้ถึงฉบับแก้ไขครั้งที่ ${k.revisionNo}` : "เคยใช้ในสัญญาต้นฉบับ"}</Empty>
                    ) : k.cabinets > 0 ? (
                      <>
                        <span className="font-semibold text-primary">{fmt(k.cabinets)}</span>
                        <span className="text-ink-muted"> ตู้ · {formatBaht(k.monthly)} บาท/เดือน</span>
                      </>
                    ) : (
                      <Empty>ไม่มีตู้ในระยะปัจจุบัน</Empty>
                    )}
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

/** ข้อมูลสถานที่ — แบบกะทัดรัด (ชื่อ/เขต/จังหวัด/แผนที่เรียงแถวเดียวในจอกว้าง) วางไว้บนสุดของคอลัมน์หลัก */
function SiteInfo({ s }: { s: SiteDetail }) {
  const link = mapLink(s);
  const hasPoint = !!(s.latitude && s.longitude);
  return (
    <section aria-labelledby="info-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="border-b border-divider px-5 py-4">
        <h2 id="info-title" className="text-lg font-semibold">ข้อมูลสถานที่</h2>
      </div>
      <dl className="grid gap-x-5 gap-y-4 px-5 py-4 sm:grid-cols-3">
        <Info label="การไฟฟ้าเขต">
          {s.region ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <RegionBadge region={s.region} /> {s.region.office}
            </span>
          ) : (
            <Empty />
          )}
        </Info>
        <Info label="จังหวัด / อำเภอ">{s.province || s.district ? [s.province, s.district].filter(Boolean).join(" / ") : <Empty />}</Info>
        <Info label="Google Map">
          {hasPoint ? <span className="tabular-nums">{`${s.latitude}, ${s.longitude}`}</span> : link ? "มีลิงก์แผนที่" : <Empty />}
          {link && (
            <>
              {" "}
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 hover:text-brand-purple">
                <ExternalLink className="size-3.5" aria-hidden="true" /> เปิด
              </a>
            </>
          )}
        </Info>
        {s.aliases.length > 0 && (
          <Info label="ชื่ออื่น (จากการรวม / เปลี่ยนชื่อ)" className="sm:col-span-3">
            {s.aliases.join(" · ")}
          </Info>
        )}
      </dl>
      {hasPoint && (
        <iframe
          title={`แผนที่ ${s.name}`}
          src={`https://maps.google.com/maps?q=${s.latitude},${s.longitude}&z=15&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="mt-3 h-40 w-full rounded-card border border-border bg-cream"
        />
      )}
    </section>
  );
}

async function SiteContent({ params }: { params: PageProps<"/sites/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [s, user, devices] = await Promise.all([getSite(id), getCurrentUser(), loadSiteDevices(id)]);
  if (!s) notFound();
  // AuditLog ไม่มีคอลัมน์บอกสถานที่ → ตัวสถานที่เอง + ทรัพย์สินที่มีอยู่ (id) + แถวสร้าง/ลบทรัพย์สินที่บันทึก siteId ไว้ในค่า
  const history = await loadHistory(
    {
      OR: [
        { entity: "Site", entityId: s.id },
        { entity: "SiteAsset", entityId: { in: s.assets.map((a) => a.id) } },
        { entity: "SiteAsset", newValue: { path: ["siteId"], equals: s.id } },
        { entity: "SiteAsset", oldValue: { path: ["siteId"], equals: s.id } },
      ],
    },
    20,
  );
  // สิทธิ์: กบท. และ กบข./กดส. (เจ้าหน้าที่เขต) แก้ไขได้ ผู้บริหารดูอย่างเดียว
  const canEdit = (user.role === "KBT" || user.role === "TECH") && !s.deleted;
  const options = canEdit ? await loadSiteFormOptions() : null;
  // หัวหน้า: เขต · จังหวัด / อำเภอ — เห็นที่ตั้งโดยไม่ต้องเลื่อนไปดูการ์ดข้อมูลสถานที่
  const place = [s.province, s.district].filter(Boolean).join(" / ");
  const description = ["สถานที่ติดตั้งอุปกรณ์", s.deleted ? "ซ่อนแล้ว (ดูเป็นประวัติอย่างเดียว)" : null, s.region ? `${s.region.code} ${s.region.office}` : null, place || null].filter(Boolean).join(" · ");
  const link = mapLink(s);

  const actions = (
    <>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <ExternalLink aria-hidden="true" /> Google Map
        </a>
      )}
      {options && (
        <SiteFormButton
          siteId={s.id}
          options={options}
          initial={{ name: s.name, regionId: s.region?.id ?? null, province: s.province, district: s.district, map: mapFieldValue(s) }}
        />
      )}
      {canEdit && (
        <ConfirmDelete
          action={deleteSite.bind(null, s.id, true)}
          title={s.keepsHistory ? "ยืนยันซ่อนสถานที่นี้?" : "ยืนยันลบสถานที่นี้?"}
          description={`${s.name}${s.keepsHistory ? ` จะถูกซ่อนจากรายการและตัวเลือก (ซ่อนแทนลบ เพราะมี ${s.historyReasons.join(", ")} อ้างถึงอยู่) แต่ข้อมูลเดิมยังเปิดดูได้เป็นประวัติ` : " จะถูกลบออกจากระบบ"} — ประวัติการลบจะถูกบันทึกไว้`}
          confirmLabel={s.keepsHistory ? "ยืนยันซ่อน" : "ยืนยันลบ"}
          pendingLabel={s.keepsHistory ? "กำลังซ่อน…" : "กำลังลบ…"}
          trigger={
            <>
              <Trash2 aria-hidden="true" /> {s.keepsHistory ? "ซ่อน" : "ลบ"}
            </>
          }
          triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
        />
      )}
    </>
  );

  return (
    <>
      <BackLink />
      <PageHeader title={s.name} description={description} actions={actions} />
      <div className="flex flex-col gap-5">
        <Stats s={s} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <SiteInfo s={s} />
            <AssetsCard siteId={s.id} siteName={s.name} assets={s.assets} owners={s.owners} canEdit={canEdit} />
            <MaintenanceCard
              siteId={s.id}
              siteName={s.name}
              note={s.maintenanceNote}
              updatedAt={s.maintenanceUpdatedAt}
              updatedBy={s.maintenanceUpdatedBy}
              files={s.maintenanceFiles}
              canEdit={canEdit}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Contracts rows={s.contracts} />
            <SiteDevicesCard devices={devices} />
            {canEdit && <DuplicatesCard siteId={s.id} siteName={s.name} similar={s.similar} others={s.others} />}
            <HistoryCard items={history.map((e) => e.item)} preview={5} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function SitePage({ params }: PageProps<"/sites/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="สถานที่" />
          <DetailSkeleton />
        </>
      }
    >
      <SiteContent params={params} />
    </Suspense>
  );
}
