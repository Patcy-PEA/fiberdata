import type { Metadata } from "next";
import { connection } from "next/server";
import { FilePlus2, PencilLine } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ConnectionForm } from "@/components/connections/connection-form";
import { FileStart } from "@/components/connections/file-start";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadConnectionOptions } from "@/lib/connections/load";
import { canManageConnection, canMakeQuotation } from "@/lib/connections/permissions";
import { emptyConnection } from "@/lib/connections/validate";

export const metadata: Metadata = { title: "เพิ่มใบยืนยันการเชื่อมต่อ · Fiber Data" };

const CARD = "group flex flex-col gap-3 rounded-2xl border border-divider bg-surface p-6 outline-none transition-colors hover:border-primary/40 hover:bg-brand-purple-soft/30 focus-visible:ring-2 focus-visible:ring-ring";

/** เลือกวิธีเริ่มใบ: กรอกในระบบ หรือแนบไฟล์ที่บริษัทกรอกมา */
function Chooser() {
  return (
    <div className="mx-auto grid max-w-[760px] gap-4 sm:grid-cols-2">
      <Link href="/connections/new?mode=form" className={CARD}>
        <PencilLine className="size-7 text-primary" aria-hidden="true" />
        <span className="text-lg font-semibold text-primary">กรอกในระบบ</span>
        <span className="text-sm text-ink-muted">กรอกผลตรวจสอบหน้างานและรายการบริการ ส่งให้ กบท. แล้วสร้างใบเสนอต่อได้เลย</span>
      </Link>
      <Link href="/connections/new?mode=file" className={CARD}>
        <FilePlus2 className="size-7 text-primary" aria-hidden="true" />
        <span className="text-lg font-semibold text-primary">แนบไฟล์ที่บริษัทกรอกมา</span>
        <span className="text-sm text-ink-muted">เมื่อบริษัทกรอกฟอร์มมาแล้ว เลือกเขตและบริษัท แล้วแนบไฟล์ไว้เป็นใบร่าง</span>
      </Link>
    </div>
  );
}

async function New({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  await connection();
  const { mode } = await searchParams;
  const user = await getCurrentUser();
  if (!canManageConnection(user)) return <ReadOnly backHref="/connections" message="การบันทึกใบยืนยันการเชื่อมต่อทำได้เฉพาะ กดส. และ กบท." />;
  if (mode !== "form" && mode !== "file") return <Chooser />;
  const options = await loadConnectionOptions();
  if (mode === "file") return <FileStart options={options} />;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  // ยังไม่มีใบในระบบ → แนบไฟล์ได้หลังบันทึกร่างครั้งแรก (แผงไฟล์แนบผูกกับใบที่มี id แล้ว)
  const filesPanel = (
    <div className="rounded-xl border border-dashed border-input px-5 py-4 text-sm text-ink-muted">
      บันทึกร่างก่อน แล้วจะแนบไฟล์ได้ — รูป (JPG, PNG) หรือ PDF ไม่เกิน 25 MB
    </div>
  );
  return <ConnectionForm id={null} options={options} initial={emptyConnection(today)} status="DRAFT" sentAt={null} quotationId={null} peaSignatureUrl={null} companySignatureUrl={null} canManage canMakeQuotation={canMakeQuotation(user)} filesPanel={filesPanel} />;
}

export default function NewConnectionPage(props: { searchParams: Promise<{ mode?: string }> }) {
  return (
    <>
      <PageHeader title="เพิ่มใบยืนยันการเชื่อมต่อ" description="เลือกวิธี: กรอกในระบบ หรือแนบไฟล์ที่บริษัทกรอกมา" />
      <Suspense>
        <New searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
