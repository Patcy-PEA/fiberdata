import { ChevronLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { FilePreview } from "@/components/contracts/file-preview";
import { formatSize } from "@/components/fiber/file-bits";
import { DetailSkeleton } from "@/components/fiber/skeleton";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "ตัวอย่างไฟล์ · Fiber Data" };

function BackLink({ segmentId }: { segmentId: string }) {
  return (
    <Link
      href={`/fiber/${segmentId}`}
      className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronLeft className="size-4" aria-hidden="true" /> กลับไปเส้นทาง
    </Link>
  );
}

/** หน้าตัวอย่างไฟล์แนบของเส้นทาง — ตรวจว่าไฟล์เป็นของเส้นทางนี้ก่อนแสดง ทุกบทบาทเปิดดูได้ */
async function FileContent({ params }: { params: PageProps<"/fiber/[id]/files/[docId]">["params"] }) {
  await connection();
  const { id, docId } = await params;
  const [doc, seg] = await Promise.all([
    db.document.findUnique({ where: { id: docId }, select: { id: true, fiberSegmentId: true, title: true, fileName: true, mimeType: true, sizeBytes: true } }),
    db.fiberSegment.findUnique({ where: { id }, select: { nodeA: true, nodeB: true } }),
  ]);
  if (!doc || !seg || doc.fiberSegmentId !== id) notFound();

  const route = `${seg.nodeA} → ${seg.nodeB}`;
  const description = [route, doc.fileName, formatSize(doc.sizeBytes)].filter(Boolean).join(" · ");

  return (
    <>
      <BackLink segmentId={id} />
      <PageHeader
        title={doc.title ?? doc.fileName}
        description={description}
        actions={
          <a href={`/api/documents/${doc.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Download aria-hidden="true" /> เปิดไฟล์เดิม
          </a>
        }
      />
      <FilePreview url={`/api/documents/${doc.id}`} fileName={doc.fileName} mimeType={doc.mimeType} frameClass="h-[75vh] min-h-[480px]" />
    </>
  );
}

export default function SegmentFilePreviewPage(props: PageProps<"/fiber/[id]/files/[docId]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="ตัวอย่างไฟล์" />
          <DetailSkeleton />
        </>
      }
    >
      <FileContent {...props} />
    </Suspense>
  );
}
