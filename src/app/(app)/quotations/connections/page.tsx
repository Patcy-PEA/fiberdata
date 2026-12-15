import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectionList } from "@/components/connections/connection-list";
import { ViewTabs } from "@/components/connections/views-tabs";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadConnections } from "@/lib/connections/load";
import { canManageConnection } from "@/lib/connections/permissions";

const item = navItem("/quotations");

export const metadata: Metadata = { title: "ใบยืนยันการเชื่อมต่อ · Fiber Data" };

async function Content() {
  await connection();
  const items = await loadConnections();
  return (
    <>
      <ViewTabs active="connections" waiting={items.filter((c) => c.status === "SENT").length} />
      <ConnectionList items={items} />
    </>
  );
}

async function AddButton() {
  const user = await getCurrentUser();
  if (!canManageConnection(user)) return null;
  return (
    <Link href="/quotations/connections/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มใบยืนยัน
    </Link>
  );
}

export default function ConnectionsPage() {
  return (
    <>
      <PageHeader title={item.label} description="กดส. ตรวจสอบหน้างานร่วมกับบริษัท แล้วส่งให้ กบท. จัดทำใบเสนอต่อ" actions={<AddButton />} />
      <Suspense fallback={<ContractListSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
