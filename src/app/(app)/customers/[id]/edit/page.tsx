import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomerForm } from "@/components/customers/customer-form";
import { ReadOnlyNotice } from "@/components/customers/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadLocationOptions } from "@/lib/customers/load";
import { updateCustomer } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขบริษัท · Fiber Data" };

async function EditCustomer({ params }: { params: PageProps<"/customers/[id]/edit">["params"] }) {
  await connection();
  const { id } = await params;
  const [c, user, locations] = await Promise.all([
    db.customer.findUnique({ where: { id }, select: { id: true, companyName: true, taxId: true, customerGroup: true, address: true, regions: { select: { id: true } }, provinces: { select: { id: true } } } }),
    getCurrentUser(),
    loadLocationOptions(),
  ]);
  if (!c) notFound();
  const back = `/customers/${c.id}`;

  return (
    <>
      <PageHeader title="แก้ไขข้อมูลบริษัท" description={c.companyName} />
      {user.role === "KBT" ? (
        <CustomerForm action={updateCustomer.bind(null, c.id)} initial={{ ...c, regionIds: c.regions.map((r) => r.id), provinceIds: c.provinces.map((p) => p.id) }} cancelHref={back} submitLabel="บันทึกการแก้ไข" locations={locations} />
      ) : (
        <ReadOnlyNotice backHref={back} />
      )}
    </>
  );
}

export default function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  return (
    <Suspense fallback={<PageHeader title="แก้ไขข้อมูลบริษัท" />}>
      <EditCustomer params={params} />
    </Suspense>
  );
}
