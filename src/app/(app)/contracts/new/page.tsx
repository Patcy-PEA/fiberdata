import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractForm } from "@/components/contracts/form/contract-form";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadContractFormOptions } from "@/lib/contracts/load-form";
import { createContract } from "../actions";

export const metadata: Metadata = { title: "เพิ่มสัญญา · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function NewContract({ searchParams }: PageProps<"/contracts/new">) {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnly backHref="/contracts" />;
  const [options, sp] = await Promise.all([loadContractFormOptions(), searchParams]);
  // เปิดจากหน้าลูกค้า (?customer=) → เลือกคู่สัญญาไว้ให้
  const customerId = options.customers.find((c) => c.id === one(sp.customer))?.id;
  return (
    <ContractForm mode="create" action={createContract} options={options} cancelHref="/contracts" submitLabel="บันทึกสัญญา" initialHeader={customerId ? { customerId } : undefined} />
  );
}

export default function NewContractPage(props: PageProps<"/contracts/new">) {
  return (
    <>
      <PageHeader title="เพิ่มสัญญา" description="บันทึกสัญญาต้นฉบับ (ครั้งที่ 0) พร้อมระยะและรายการบริการ" />
      <Suspense>
        <NewContract {...props} />
      </Suspense>
    </>
  );
}
