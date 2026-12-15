import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectionForm } from "@/components/connections/connection-form";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadConnectionOptions } from "@/lib/connections/load";
import { canManageConnection, canMakeQuotation } from "@/lib/connections/permissions";
import { emptyConnection } from "@/lib/connections/validate";

export const metadata: Metadata = { title: "เพิ่มใบยืนยันการเชื่อมต่อ · Fiber Data" };

async function New() {
  await connection();
  const user = await getCurrentUser();
  if (!canManageConnection(user)) return <ReadOnly backHref="/quotations/connections" message="การบันทึกใบยืนยันการเชื่อมต่อทำได้เฉพาะ กดส. และ กบท." />;
  const options = await loadConnectionOptions();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  return <ConnectionForm id={null} options={options} initial={emptyConnection(today)} status="DRAFT" sentAt={null} quotationId={null} peaSignatureUrl={null} companySignatureUrl={null} canManage canMakeQuotation={canMakeQuotation(user)} />;
}

export default function NewConnectionPage() {
  return (
    <>
      <PageHeader title="เพิ่มใบยืนยันการเชื่อมต่อ" description="กรอกผลตรวจสอบหน้างาน ตรวจแล้วกด “ส่งให้ กบท.” เพื่อให้จัดทำใบเสนอต่อ" />
      <Suspense>
        <New />
      </Suspense>
    </>
  );
}
