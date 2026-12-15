import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectionForm } from "@/components/connections/connection-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadConnection, loadConnectionOptions } from "@/lib/connections/load";
import { canManageConnection, canMakeQuotation } from "@/lib/connections/permissions";

export const metadata: Metadata = { title: "ใบยืนยันการเชื่อมต่อ · Fiber Data" };

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [user, view, options] = await Promise.all([getCurrentUser(), loadConnection(id), loadConnectionOptions()]);
  if (!view) notFound();
  return (
    <ConnectionForm
      key={`${view.id}:${view.status}:${view.sentAt ?? ""}`}
      id={view.id}
      options={options}
      initial={view.draft}
      status={view.status}
      sentAt={view.sentAt}
      quotationId={view.quotationId}
      peaSignatureUrl={view.peaSignatureUrl}
      companySignatureUrl={view.companySignatureUrl}
      canManage={canManageConnection(user)}
      canMakeQuotation={canMakeQuotation(user)}
    />
  );
}

export default function ConnectionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <>
      <PageHeader title="ใบยืนยันการเชื่อมต่อ" description="ผลตรวจสอบหน้างานร่วมกับบริษัท — ส่งออก PDF/Word หรือสร้างใบเสนอต่อได้" />
      <Suspense>
        <Detail params={props.params} />
      </Suspense>
    </>
  );
}
