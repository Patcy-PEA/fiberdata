import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BillingSheetView } from "@/components/quotations/billing-sheet-view";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { loadSheetData } from "@/lib/quotations/load-sheet";

export const metadata: Metadata = { title: "ตารางคำนวณค่าบริการ · Fiber Data" };

async function Sheet({ params }: PageProps<"/quotations/[id]/calc">) {
  await connection();
  const { id } = await params;
  const data = await loadSheetData(id);
  if (!data) notFound();
  return (
    <>
      <PageHeader
        title="ตารางคำนวณค่าบริการ"
        description={
          <>
            {data.companyName} · {data.revisionType === "ORIGINAL" ? "สัญญาใหม่" : `${REVISION_TYPE_LABEL[data.revisionType]} ของสัญญา ${data.contractNo ?? "—"}`}
            {data.letterNo ? ` · หนังสือ ${data.letterNo}` : ""}
          </>
        }
      />
      <div className="mb-4">
        <Link href={`/quotations/${id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          กลับไปใบเสนอ
        </Link>
      </div>
      <BillingSheetView data={data} />
    </>
  );
}

export default function BillingSheetPage(props: PageProps<"/quotations/[id]/calc">) {
  return (
    <Suspense>
      <Sheet {...props} />
    </Suspense>
  );
}
