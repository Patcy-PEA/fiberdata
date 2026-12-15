import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectionForm } from "@/components/connections/connection-form";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadConnection, loadConnectionOptions } from "@/lib/connections/load";
import { canManageConnection, canMakeQuotation } from "@/lib/connections/permissions";
import { attachConnectionFiles, deleteConnectionFile, updateConnectionFile } from "../actions";

export const metadata: Metadata = { title: "ใบยืนยันการเชื่อมต่อ · Fiber Data" };

async function Detail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  await connection();
  const { id } = await params;
  const { view: viewMode } = await searchParams;
  const [user, view, options] = await Promise.all([getCurrentUser(), loadConnection(id), loadConnectionOptions()]);
  if (!view) notFound();
  const canManage = canManageConnection(user);
  // ใบที่เริ่มจากไฟล์ (มีไฟล์แนบ ไม่มีรายการบริการ) แสดงตัวอย่างไฟล์เป็นหลัก — ?view=form สลับไปฟอร์มเต็มเฉพาะตอนเป็นร่าง
  const fileMode = view.files.length > 0 && view.draft.lines.length === 0 && !(view.status === "DRAFT" && viewMode === "form");
  return (
    <>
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
        canManage={canManage}
        canMakeQuotation={canMakeQuotation(user)}
        files={view.files}
        fileMode={fileMode}
      />
      {/* ฟอร์มที่บริษัทกรอกแล้ว (เขตส่งฟอร์มเปล่าให้บริษัทกรอก แล้วอัปโหลดกลับมาที่นี่) — แนบ/แก้/ลบได้เฉพาะตอนเป็นร่าง */}
      {(view.files.length > 0 || (canManage && view.status === "DRAFT")) && (
        <div className="mx-auto mt-5 max-w-[920px]">
          <SegmentFiles
            route={view.draft.companyName || "ใบยืนยันการเชื่อมต่อ"}
            files={view.files}
            canEdit={canManage && view.status === "DRAFT"}
            multiple
            subject="ใบยืนยัน"
            actions={{ attach: attachConnectionFiles.bind(null, view.id), update: updateConnectionFile.bind(null, view.id), remove: deleteConnectionFile.bind(null, view.id) }}
          />
        </div>
      )}
    </>
  );
}

export default function ConnectionPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  return (
    <>
      <PageHeader title="ใบยืนยันการเชื่อมต่อ" description="ผลตรวจสอบหน้างานร่วมกับบริษัท — ส่งออก PDF/Word หรือสร้างใบเสนอต่อได้" />
      <Suspense>
        <Detail params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
