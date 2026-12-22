import { getCurrentUser } from "@/lib/auth";
import { contentDisposition } from "@/lib/files/storage";
import { buildQuotationDoc } from "@/lib/quotations/document";
import { quotationDocx } from "@/lib/quotations/docx";
import { loadQuotation } from "@/lib/quotations/load";
import { quotationPdf } from "@/lib/quotations/pdf";

const TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

/** GET /api/quotations/:id/export?format=docx|pdf — เอกสาร "รายละเอียดค่าบริการ" (ทุก role อ่านได้) */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await getCurrentUser();
  const format = new URL(req.url).searchParams.get("format") === "pdf" ? "pdf" : "docx";
  const q = await loadQuotation((await params).id);
  if (!q) return Response.json({ message: "ไม่พบใบเสนอ" }, { status: 404 });
  const doc = buildQuotationDoc(q, q.partnerNames);
  const body = format === "pdf" ? await quotationPdf(doc) : await quotationDocx(doc);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": TYPES[format],
      "content-length": String(body.byteLength),
      "content-disposition": contentDisposition(`รายละเอียดค่าบริการ ${q.companyName}.${format}`, true),
      "cache-control": "private, max-age=0",
    },
  });
}
