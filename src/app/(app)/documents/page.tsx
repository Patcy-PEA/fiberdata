import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LibraryView } from "@/components/documents/library";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { listLibraryDocs } from "@/lib/documents/library";

const item = navItem("/documents");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

async function Content() {
  await connection(); // ข้อมูลสดทุก request
  const [user, docs] = await Promise.all([getCurrentUser(), listLibraryDocs()]);
  return <LibraryView docs={docs} canManage={user.role === "KBT"} />;
}

export default function DocumentsPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <Suspense fallback={<ListSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
