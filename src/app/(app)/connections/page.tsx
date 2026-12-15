import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConnectionList } from "@/components/connections/connection-list";
import { FileMenu } from "@/components/connections/file-menu";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadConnections } from "@/lib/connections/load";
import { canManageConnection } from "@/lib/connections/permissions";

const item = navItem("/connections");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

async function Content() {
  await connection();
  const items = await loadConnections();
  return (
    <ConnectionList items={items} />
  );
}

async function AddButton() {
  const user = await getCurrentUser();
  if (!canManageConnection(user)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* ฟอร์มเปล่าสำหรับพิมพ์ให้บริษัทไปกรอก — อยู่หน้าแรกก่อนเริ่มสร้างใบ */}
      <FileMenu href="/api/connections/blank" label="พิมพ์ฟอร์มเปล่า" icon="print" />
      <Link href="/connections/new" className={buttonVariants({ size: "lg" })}>
        <Plus aria-hidden="true" /> เพิ่มใบยืนยัน
      </Link>
    </div>
  );
}

export default function ConnectionsPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ContractListSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
