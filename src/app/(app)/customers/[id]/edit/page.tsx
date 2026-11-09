import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomerForm } from "@/components/customers/customer-form";
import { ReadOnlyNotice } from "@/components/customers/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateCustomer } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขลูกค้า · Fiber Data" };

async function EditCustomer({ params }: { params: PageProps<"/customers/[id]/edit">["params"] }) {
  await connection();
  const { id } = await params;
  const [c, user] = await Promise.all([
    db.customer.findUnique({ where: { id }, select: { id: true, companyName: true, taxId: true, customerGroup: true, address: true, status: true } }),
    getCurrentUser(),
  ]);
  if (!c) notFound();
  const back = `/customers/${c.id}`;

  return (
    <>
      <PageHeader title="แก้ไขข้อมูลลูกค้า" description={c.companyName} />
      {user.role === "KBT" ? (
        <CustomerForm action={updateCustomer.bind(null, c.id)} initial={c} cancelHref={back} submitLabel="บันทึกการแก้ไข" />
      ) : (
        <ReadOnlyNotice backHref={back} />
      )}
    </>
  );
}

export default function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  return (
    <Suspense fallback={<PageHeader title="แก้ไขข้อมูลลูกค้า" />}>
      <EditCustomer params={params} />
    </Suspense>
  );
}
