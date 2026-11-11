import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomerForm } from "@/components/customers/customer-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadLocationOptions } from "@/lib/customers/load";
import { createCustomer } from "../actions";
import { ReadOnlyNotice } from "@/components/customers/read-only";

export const metadata: Metadata = { title: "เพิ่มคู่สัญญา · Fiber Data" };

async function NewCustomerForm() {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnlyNotice />;
  return <CustomerForm action={createCustomer} cancelHref="/customers" submitLabel="บันทึกคู่สัญญา" locations={await loadLocationOptions()} />;
}

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader title="เพิ่มคู่สัญญา" description="บันทึกข้อมูลบริษัท แล้วเพิ่มผู้ประสานงานได้ในหน้ารายละเอียด" />
      <Suspense>
        <NewCustomerForm />
      </Suspense>
    </>
  );
}
