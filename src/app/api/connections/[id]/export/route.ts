import { getCurrentUser } from "@/lib/auth";
import { buildConnectionDoc } from "@/lib/connections/document";
import { connectionDocx } from "@/lib/connections/docx";
import { loadConnectionDoc } from "@/lib/connections/load";
import { connectionPdf } from "@/lib/connections/pdf";
import { contentDisposition } from "@/lib/files/storage";

/** GET /api/connections/:id/export?format=pdf|docx — แบบยืนยันการเชื่อมต่อระบบสื่อสาร (ทุก role อ่านได้) */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await getCurrentUser();
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "pdf" && format !== "docx") return Response.json({ message: "format ต้องเป็น pdf หรือ docx" }, { status: 400 });
  const found = await loadConnectionDoc((await params).id);
  if (!found) return Response.json({ message: "ไม่พบใบยืนยัน" }, { status: 404 });
  const doc = buildConnectionDoc(found.doc);
  const body = format === "pdf" ? await connectionPdf(doc) : await connectionDocx(doc);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-length": String(body.byteLength),
      "content-disposition": contentDisposition(`ใบยืนยันการเชื่อมต่อ ${found.fileName}.${format}`, true),
      "cache-control": "private, max-age=0",
    },
  });
}
