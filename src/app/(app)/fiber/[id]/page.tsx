import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractStatusBadge, RegionBadge } from "@/components/customers/badges";
import { CoreGrid } from "@/components/fiber/core-grid";
import { CORE_DOT, CoreBar } from "@/components/fiber/core-tone";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { LineCoresPanel } from "@/components/fiber/line-cores";
import { LossHistory } from "@/components/fiber/loss-history";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { HistoryCard } from "@/components/history/history-list";
import { OpenReservationsSection } from "@/components/reservations/reservation-card";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatKm } from "@/lib/fiber/compute";
import { CABLE_LABEL } from "@/lib/fiber/labels";
import { getSegment, type ContractUse, type SegmentDetail } from "@/lib/fiber/load";
import { formatDateTimeBE } from "@/lib/format";
import { loadHistory } from "@/lib/history/load";
import { loadReservationOptions } from "@/lib/reservations/load";
import { siteIdsByName } from "@/lib/sites/load";
import { cn } from "@/lib/utils";
import { attachSegmentFile, deleteSegment, deleteSegmentFile, updateSegmentFile } from "../actions";

export const metadata: Metadata = { title: "เส้นทาง · Fiber Data" };

const card = "rounded-card border border-border bg-card shadow-card";

function BackLink() {
  return (
    <Link
      href="/fiber"
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> เส้นทางทั้งหมด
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

/** ตัวเลขสรุป — "รอระบุ" แยกจาก "ว่าง" (REQUIREMENTS §3) */
function Stats({ s }: { s: SegmentDetail }) {
  const c = s.counts;
  const stats = [
    { label: "ระยะทาง", value: formatKm(s.distanceKm), unit: "km", dot: null },
    { label: "ใช้งาน", value: `${c.inUse}`, unit: `จาก ${c.total} core`, dot: CORE_DOT.IN_USE },
    { label: "รอระบุ", value: `${c.pending}`, unit: "core", dot: CORE_DOT.PENDING },
    { label: "ว่าง", value: `${c.free}`, unit: "core", dot: cn(CORE_DOT.FREE, "ring-1 ring-ink-subtle/40") },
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

/** ต้นทาง/ปลายทางที่เป็นสถานที่ในระบบ → ลิงก์ไปหน้าสถานที่ */
function NodeLink({ name, siteId }: { name: string; siteId?: string }) {
  if (!siteId) return <>{name}</>;
  return (
    <Link href={`/sites/${siteId}`} className="font-medium text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring">
      {name}
    </Link>
  );
}

function SegmentInfo({ s, siteIds }: { s: SegmentDetail; siteIds: Map<string, string> }) {
  return (
    <section aria-labelledby="info-title" className={cn(card, "px-5 py-5 sm:px-6")}>
      <h2 id="info-title" className="mb-4 text-lg font-semibold">
        ข้อมูลเส้นทาง
      </h2>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Info label="ต้นทาง">
          <NodeLink name={s.nodeA} siteId={siteIds.get(s.nodeA)} />
        </Info>
        <Info label="ปลายทาง">
          <NodeLink name={s.nodeB} siteId={siteIds.get(s.nodeB)} />
        </Info>
        <Info label="ชนิดสาย">{s.cableType ? CABLE_LABEL[s.cableType] : <Empty />}</Info>
        <Info label="มาตรฐานเส้นใย">{s.fiberStandard ?? <Empty />}</Info>
        <Info label="เขต">{s.region ? <RegionBadge region={s.region} /> : <Empty />}</Info>
        <Info label="จังหวัด / อำเภอ">{s.province || s.district ? [s.province, s.district].filter(Boolean).join(" / ") : <Empty />}</Info>
        <Info label="หมายเหตุ" className="sm:col-span-2">
          {s.note ? <span className="whitespace-pre-line">{s.note}</span> : <Empty>—</Empty>}
        </Info>
      </dl>
      <p className="mt-5 border-t border-divider pt-3 text-sm text-ink-subtle">
        สร้างเมื่อ {formatDateTimeBE(s.createdAt)} · แก้ไขล่าสุด {formatDateTimeBE(s.updatedAt)}
      </p>
    </section>
  );
}

function Contracts({ rows }: { rows: ContractUse[] }) {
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
            <li key={k.contractId}>
              <Link
                href={`/contracts/${k.contractId}`}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold text-primary">
                    {k.contractNo}
                    {k.revisionNo > 0 && <span className="ml-2 text-sm font-normal text-ink-muted">แก้ไขครั้งที่ {k.revisionNo}</span>}
                  </p>
                  <p className="text-sm break-words text-ink-muted">{k.companyName}</p>
                  {k.sharedWith.length > 0 && <p className="mt-1 text-sm break-words text-ink-muted">ใช้ร่วมกับ {k.sharedWith.join(", ")}</p>}
                </div>
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                  <ContractStatusBadge status={k.status} />
                  <p className="text-sm tabular-nums">
                    {k.numbers.length > 0 && (
                      <>
                        <span className="text-ink-muted">core </span>
                        <span className="font-semibold text-primary">{k.numbers.join(", ")}</span>
                      </>
                    )}
                    {k.numbers.length > 0 && k.pending > 0 && <span className="text-ink-muted"> · </span>}
                    {k.pending > 0 && (
                      <>
                        <span className="text-ink-muted">รอระบุ </span>
                        <span className="font-semibold text-primary">{k.pending}</span>
                        <span className="text-ink-muted"> core</span>
                      </>
                    )}
                    {k.numbers.length === 0 && k.pending === 0 && <Empty>ไม่มี core ที่ผูกอยู่</Empty>}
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

async function SegmentContent({ params }: { params: PageProps<"/fiber/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const [s, user, { customers }] = await Promise.all([getSegment(id), getCurrentUser(), loadReservationOptions()]);
  if (!s) notFound();
  const siteIds = await siteIdsByName([s.nodeA, s.nodeB]);
  // AuditLog ไม่มีคอลัมน์บอกเส้นทาง → กรองด้วย id ของ core (รวมแถว "รอระบุ" ที่ยังไม่มีเลข) + ตัวเส้นทางเอง
  const coreIds = (await db.coreAssignment.findMany({ where: { segmentId: s.id }, select: { id: true } })).map((c) => c.id);
  // ซ่อนแถว "เหตุผลของสถานะ" — ทุกครั้งที่เปลี่ยนสถานะจะมีแถวนี้ซ้อนอีกแถว (เหตุผลยังอยู่ใน audit log)
  const history = await loadHistory(
    {
      AND: [
        { OR: [{ entity: "CoreAssignment", entityId: { in: coreIds } }, { entity: "FiberSegment", entityId: s.id }] },
        { OR: [{ field: null }, { field: { not: "statusReason" } }] },
      ],
    },
    20,
  );
  // REQUIREMENTS §2: กบท. แก้เส้นทาง + สถานะ core; กบข./กดส. บันทึกผล OTDR; ระบุเลข core ได้ทั้งสองหน่วย
  // เส้นทางที่ลบแล้ว (ซ่อนไว้เป็นประวัติของสัญญาเดิม) ดูได้อย่างเดียว
  const deleted = s.deletedAt !== null;
  const isKbt = user.role === "KBT" && !deleted;
  const isTech = user.role === "TECH" && !deleted;
  const route = `${s.nodeA} → ${s.nodeB}`;

  // ลบ/ซ่อน: มีสัญญาหรือไฟล์/OTDR อ้างถึง → ซ่อนเป็นประวัติแทนการลบจริง (เหมือนหน้าเส้นทาง Bandwidth)
  const keepsHistory = s.lineItemCount > 0 || s.files.length > 0 || s.otdr.length > 0;
  const blockers = s.deleteBlockers.contracts.map((k) => k.contractNo);
  const actions = isKbt && (
    <>
      <Link href={`/fiber/${s.id}/edit`} className={buttonVariants({ size: "lg" })}>
        <Pencil aria-hidden="true" /> แก้ไข
      </Link>
      <ConfirmDelete
        action={deleteSegment.bind(null, s.id)}
        title={keepsHistory ? "ซ่อนเส้นทางนี้?" : "ลบเส้นทางนี้?"}
        confirmLabel={keepsHistory ? "ยืนยันซ่อน" : "ยืนยันลบ"}
        pendingLabel={keepsHistory ? "กำลังซ่อน…" : "กำลังลบ…"}
        description={
          blockers.length || s.deleteBlockers.cores.length
            ? `ยังใช้อยู่: ${[...blockers, ...(s.deleteBlockers.cores.length ? [`core ${s.deleteBlockers.cores.join(", ")} ที่ตั้งสถานะไว้`] : [])].join(", ")} — จัดการก่อนแล้วลบอีกครั้ง`
            : keepsHistory
              ? `${route} จะถูกซ่อนจากรายการ สัญญาเดิม ไฟล์แนบ และผล OTDR ยังเปิดดูได้เป็นประวัติ`
              : `${route} จะถูกลบออกจากทะเบียนจริง — ประวัติการแก้ไขยังอยู่ใน audit log`
        }
        trigger={
          <>
            <Trash2 aria-hidden="true" /> {keepsHistory ? "ซ่อน" : "ลบ"}
          </>
        }
        triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
      />
    </>
  );
  const description = [s.cableType ? CABLE_LABEL[s.cableType] : "ยังไม่ระบุชนิดสาย", `${s.totalCores} core`, s.region ? `${s.region.code} ${s.region.office}` : null].filter(Boolean).join(" · ");

  return (
    <>
      <BackLink />
      <PageHeader title={route} description={description} actions={actions} />
      <div className="flex flex-col gap-5">
        {s.deletedAt && (
          <p role="status" className="rounded-card border border-danger/25 bg-danger/5 px-5 py-3.5 text-sm leading-relaxed">
            <span className="font-semibold text-danger">เส้นทางนี้ถูกลบแล้ว</span> เมื่อ {formatDateTimeBE(s.deletedAt)} — แสดงไว้เป็นประวัติของสัญญาเดิมเท่านั้น แก้ไขไม่ได้
          </p>
        )}
        <Stats s={s} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <section aria-labelledby="cores-title" className={cn(card, "px-5 py-5 sm:px-6")}>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div>
                  <h2 id="cores-title" className="text-lg font-semibold">
                    สถานะ core
                  </h2>
                  <p className="text-sm text-ink-muted">{isKbt ? "กดที่ core เพื่อดูรายละเอียดหรือกำหนดสถานะ" : "กดที่ core เพื่อดูรายละเอียด"}</p>
                </div>
                <CoreBar counts={s.counts} className="w-full max-w-48" />
              </div>
              <CoreGrid segmentId={s.id} cells={s.cells} counts={s.counts} canSetStatus={isKbt} canReserve={isKbt || isTech} customers={customers} />
              <div className="mt-5 flex flex-col gap-3 empty:hidden">
                <OpenReservationsSection rows={s.reservations} customers={customers} canEdit={isKbt || isTech} mayConfirm={isTech} viewerId={user.id} peaUsers={s.cells.filter((c) => c.status === "PEA_INTERNAL").map((c) => ({ name: c.usedBy, at: `core ${c.number}` }))} />
                {/* useSearchParams (?assign=) ต้องอยู่ใน Suspense */}
                <Suspense fallback={null}>
                  <LineCoresPanel segmentId={s.id} lines={s.lines} cells={s.cells} canAssign={isTech || isKbt} />
                </Suspense>
              </div>
            </section>
            <SegmentFiles
              route={route}
              files={s.files}
              canEdit={isKbt}
              actions={{ attach: attachSegmentFile.bind(null, s.id), update: updateSegmentFile.bind(null, s.id), remove: deleteSegmentFile.bind(null, s.id) }}
            />
            <LossHistory segmentId={s.id} route={route} otdr={s.otdr} loss={s.loss} totalCores={s.totalCores} canRecord={isTech || isKbt} />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Contracts rows={s.contracts} />
            <SegmentInfo s={s} siteIds={siteIds} />
            <HistoryCard items={history.map((e) => e.item)} preview={2} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function SegmentPage({ params }: PageProps<"/fiber/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink />
          <PageHeader title="เส้นทาง" />
          <DetailSkeleton />
        </>
      }
    >
      <SegmentContent params={params} />
    </Suspense>
  );
}
