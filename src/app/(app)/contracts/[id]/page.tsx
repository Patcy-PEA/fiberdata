import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { HistoryCard } from "@/components/history/history-list";
import { card, EmptyState, revisionLabel } from "@/components/contracts/detail/bits";
import { ChangeSummary } from "@/components/contracts/detail/change-summary";
import { ContractHeader } from "@/components/contracts/detail/contract-header";
import { CancelContract } from "@/components/contracts/detail/cancel-contract";
import { DeleteContract } from "@/components/contracts/detail/delete-contract";
import { HeaderEdit } from "@/components/contracts/detail/header-edit";
import { FileViewer } from "@/components/contracts/detail/file-viewer";
import { GuaranteeCard } from "@/components/contracts/detail/guarantee-card";
import { GuaranteeSummary } from "@/components/contracts/detail/guarantee-summary";
import { ServiceTables } from "@/components/contracts/detail/service-tables";
import { VersionPicker } from "@/components/contracts/detail/version-picker";
import { ContractDetailSkeleton } from "@/components/contracts/skeleton";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadContractPortsByRoute } from "@/lib/bandwidth/load";
import { loadPortTargets, loadRouteNames } from "@/lib/bandwidth/load-routes";
import { loadCoreAssignTargets } from "@/lib/contracts/load-cores";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { getContract, type ContractDetail } from "@/lib/contracts/load-detail";
import { db } from "@/lib/db";
import { loadHistory } from "@/lib/history/load";
import { deleteContract, deleteRevision } from "../actions";
import { changeSummary, currentMonthlyTotal, groupServices, pickView, previousPhase } from "@/lib/contracts/view";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "สัญญา · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** ค่าตั้งต้นและตัวเลือกของแผงแก้ไขหัวสัญญา */
async function loadHeaderEdit(c: ContractDetail) {
  const [k, customers, regions] = await Promise.all([
    db.contract.findUnique({ where: { id: c.id }, select: { regions: { select: { id: true } } } }),
    db.customer.findMany({ select: { id: true, companyName: true }, orderBy: { companyName: "asc" } }),
    db.region.findMany({ select: { id: true, code: true, office: true }, orderBy: { code: "asc" } }),
  ]);
  const partnerIds = [...new Set(c.revisions.flatMap((r) => [...r.sharedWith.map((x) => x.id), ...r.phases.flatMap((p) => p.lineItems.flatMap((l) => l.sharedWith.map((x) => x.id)))]))];
  return {
    initial: {
      contractNo: c.contractNo,
      customerId: c.customer.id,
      guaranteeType: c.guaranteeType ?? ("" as const),
      regionIds: k?.regions.map((r) => r.id) ?? [],
      autoRenewYears: String(c.autoRenewYears),
      paymentDays: String(c.paymentDays),
      note: c.note ?? "",
    },
    customers,
    regions,
    partnerIds,
  };
}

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

async function ContractContent({ params, searchParams }: PageProps<"/contracts/[id]">) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [c, user] = await Promise.all([getContract(id), getCurrentUser()]);
  if (!c) notFound();
  const canEdit = user.role === "KBT";
  const today = todayIso();

  const cancelled = c.status === "CANCELLED";
  const { revision, phase, effective } = pickView(c.revisions, today, { rev: one(sp.rev), phase: one(sp.phase) }, { cancelled });
  const prev = revision && phase ? previousPhase(c.revisions, revision.revisionNo, phase.phaseNo) : null;
  const summary = phase && revision && revision.revisionNo > 0 ? changeSummary(phase, prev) : null;
  const services = phase ? groupServices(phase, revision && revision.revisionNo > 0 ? prev : null, c.id) : null;

  let prevLabel = "";
  if (prev && phase && revision) {
    if (phase.phaseNo > 1) prevLabel = `ระยะที่ ${prev.phaseNo}`;
    else {
      const prevRev = c.revisions.find((r) => r.phases.some((p) => p.id === prev.id));
      prevLabel = prevRev ? `${prevRev.revisionNo > 0 ? "ข้อตกลงแก้ไขเพิ่มเติม " : ""}${revisionLabel(prevRev.revisionNo)}${prevRev.phases.length > 1 ? ` ระยะที่ ${prev.phaseNo}` : ""}` : "ครั้งก่อน";
    }
  }
  const title = revision ? `${revisionLabel(revision.revisionNo)}${revision.phases.length > 1 && phase ? ` · ระยะที่ ${phase.phaseNo}` : ""}` : "";
  const revisionRefs = c.revisions.map((r) => ({ id: r.id, revisionNo: r.revisionNo }));
  // แผงแก้ไขหัวสัญญา (กบท., ทุกสัญญายกเว้นที่ยกเลิก) — โหลดรายชื่อบริษัท/เขตเฉพาะเมื่อแก้ได้
  const headerEdit = canEdit && !cancelled ? await loadHeaderEdit(c) : null;
  // ประเภทหลักประกันตามรายการของฉบับที่ดู (เช่น "เงินสด + e-LG"); ฉบับเก่าที่ไม่มีรายการใช้ประเภทระดับสัญญา
  const guaranteeKinds = [...new Set(revision?.guarantees.map((g) => GUARANTEE_TYPE_LABEL[g.type]) ?? [])];
  const typeLabel = guaranteeKinds.length ? guaranteeKinds.join(" + ") : c.guaranteeType ? GUARANTEE_TYPE_LABEL[c.guaranteeType] : null;
  const revisionFiles =revision ? c.documents.filter((d) => d.revisionId === revision.id).length : 0;
  // กบท. และ กบข./กดส. ระบุเลข core ได้จากหน้านี้ — โหลดตาราง core ของเส้นทางที่รายการยังมี core ผูกอยู่
  const coreLineIds =
    (user.role === "TECH" || user.role === "KBT") && services
      ? services.groups.flatMap((g) => (g.kind === "ROUTE" ? g.rows.filter((r) => r.line.cores.pending + r.line.cores.numbered.length > 0).map((r) => r.line.id) : []))
      : [];
  const assign = await loadCoreAssignTargets(coreLineIds);
  // port ของเส้นทาง Bandwidth ที่สัญญานี้ใช้ — จับคู่กับรายการด้วย bandwidthRouteId
  const hasBandwidth = services?.groups.some((g) => g.kind === "BANDWIDTH");
  const bwPorts = hasBandwidth ? await loadContractPortsByRoute(c.id) : undefined;
  // กบท. และ กบข./กดส. ระบุ port ได้จากหน้านี้ — โหลดอุปกรณ์ของเส้นทางที่รายการยังระบุ port ไม่ครบ
  const bwPendingRoutes =
    (user.role === "TECH" || user.role === "KBT") && services
      ? [
          ...new Set(
            services.groups.flatMap((g) =>
              g.kind === "BANDWIDTH" ? g.rows.filter((r) => r.line.bandwidthRouteId && (bwPorts?.[r.line.bandwidthRouteId]?.length ?? 0) < (r.line.circuitCount ?? 1)).map((r) => r.line.bandwidthRouteId!) : [],
            ),
          ),
        ]
      : [];
  const [bwTargets, bwRouteNames] = await Promise.all([loadPortTargets(bwPendingRoutes), loadRouteNames(bwPendingRoutes)]);

  return (
    <>
      <BackLink />
      <PageHeader title={c.contractNo} />
      <div className="flex flex-col gap-5">
        <ContractHeader
          c={{ ...c, monthlyTotal: currentMonthlyTotal(c.revisions, today, { cancelled }) ?? c.monthlyTotal }}
          sharedWith={revision?.sharedWith ?? []}
          guaranteeTypeLabel={typeLabel}
          edit={headerEdit && <HeaderEdit contractId={c.id} {...headerEdit} />}
          renderGuarantee={(label) =>
            revision && (
              <GuaranteeSummary
                label={label}
                history={[...c.revisions].sort((a, b) => a.revisionNo - b.revisionNo).map((r) => ({ revisionNo: r.revisionNo, label: revisionLabel(r.revisionNo), total: r.guaranteeAmount, items: r.guarantees }))}
                selected={revision.revisionNo}
                today={today}
                editHref={canEdit && !cancelled && revision.revisionNo === c.revisions[0]?.revisionNo ? `/contracts/${c.id}/edit?rev=${revision.revisionNo}` : undefined}
              />
            )
          }
        />

        {revision && effective && (
          <VersionPicker
            contractId={c.id}
            revisions={c.revisions.map((r) => ({
              revisionNo: r.revisionNo,
              revisionType: r.revisionType,
              signedDate: r.signedDate,
              monthly: pickView(c.revisions, today, { rev: String(r.revisionNo) }, { cancelled }).phase?.monthlyTotal ?? "0",
              totalValue: r.totalContractValue,
              guarantee: r.guaranteeAmount,
            }))}
            guaranteeType={typeLabel}
            actions={
              canEdit && c.status !== "CANCELLED" ? (
                revision.revisionNo === c.revisions[0]?.revisionNo ? (
                  <>
                    <Link href={`/contracts/${c.id}/edit?rev=${revision.revisionNo}`} className={buttonVariants({ variant: "outline" })}>
                      <Pencil aria-hidden="true" /> แก้ไข
                    </Link>
                    {revision.revisionNo > 0 && (
                      <ConfirmDelete
                        action={deleteRevision.bind(null, c.id, revision.revisionNo)}
                        title={`ลบเอกสารการเปลี่ยนแปลงครั้งที่ ${revision.revisionNo}?`}
                        description={`ใช้เมื่อบันทึกเอกสารนี้ผิด — ${revisionLabel(revision.revisionNo - 1)} กลับมามีผล core ผูกกลับกับฉบับนั้น${
                          revisionFiles ? ` และไฟล์ของครั้งนี้ ${revisionFiles} ไฟล์จะถูกลบด้วย` : ""
                        } · ลบแล้วกู้คืนไม่ได้ ประวัติการลบบันทึกไว้`}
                        triggerClassName={cn(buttonVariants({ variant: "outline" }), "text-danger hover:bg-danger/5 hover:text-danger")}
                        trigger={
                          <>
                            <Trash2 aria-hidden="true" /> ลบ
                          </>
                        }
                      />
                    )}
                  </>
                ) : (
                  <span className="text-xs text-ink-subtle">แก้ไขได้เฉพาะฉบับล่าสุด</span>
                )
              ) : null
            }
            selected={revision.revisionNo}
            effective={effective}
            canAdd={canEdit && c.status !== "CANCELLED"}
          />
        )}

        {revision && phase && (summary || revision.phases.length > 1) && (
          <ChangeSummary s={summary} prevLabel={prevLabel} phases={revision.phases} selectedPhase={phase.phaseNo} revisionNo={revision.revisionNo} contractId={c.id} />
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <FileViewer key={revision?.id ?? "none"} docs={c.documents} contractId={c.id} selectedRevisionId={revision?.id ?? null} canEdit={canEdit} revisions={revisionRefs} />
            {revision && <GuaranteeCard items={revision.guarantees} total={revision.guaranteeAmount} fileCount={c.documents.filter((d) => d.revisionId === revision.id && d.kind === "GUARANTEE").length} today={today} />}
            {canEdit && (
              <DeleteContract action={deleteContract.bind(null, c.id)} contractNo={c.contractNo} companyName={c.customer.companyName} revisionCount={c.revisions.length} fileCount={c.documents.length}>
                <CancelContract contractId={c.id} contractNo={c.contractNo} cancelledFrom={cancelled ? c.cancelledFrom : null} cancelRef={c.cancelRef} />
              </DeleteContract>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {services && services.groups.length > 0 ? (
              <ServiceTables groups={services.groups} total={services.total} title={title} assign={assign} bwPorts={bwPorts} bwTargets={bwTargets} bwRouteNames={bwRouteNames} contract={{ id: c.id, contractNo: c.contractNo, companyName: c.customer.companyName }} />
            ) : (
              <div className={cn(card, "min-w-0")}>
                <EmptyState>ยังไม่มีรายการบริการในฉบับนี้</EmptyState>
              </div>
            )}
            {/* shortcut: ดึงซ้ำด้วย id ของแถวที่โหลดมาแล้ว — ให้การ์ดเดียวกับหน้า Fiber/Bandwidth; ถ้าช้าให้รวมเข้า getContract */}
            <HistoryCard items={(await loadHistory({ id: { in: c.history.map((h) => Number(h.id)) } }, 50)).map((e) => e.item)} />
          </div>
        </div>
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
