import { getCurrentUser } from "@/lib/auth";
import { buildConnectionDoc } from "@/lib/connections/document";
import { connectionDocx } from "@/lib/connections/docx";
import { connectionPdf } from "@/lib/connections/pdf";
import { contentDisposition } from "@/lib/files/storage";

/** GET /api/connections/blank?format=pdf|docx — ฟอร์มเปล่าสำหรับพิมพ์ไปกรอกมือหน้างาน */
export async function GET(req: Request) {
  await getCurrentUser();
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "pdf" && format !== "docx") return Response.json({ message: "format ต้องเป็น pdf หรือ docx" }, { status: 400 });
  const doc = buildConnectionDoc(null);
  const body = format === "pdf" ? await connectionPdf(doc) : await connectionDocx(doc);
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-length": String(body.byteLength),
      "content-disposition": contentDisposition(`แบบยืนยันการเชื่อมต่อระบบสื่อสาร (ฟอร์มเปล่า).${format}`, true),
      "cache-control": "private, max-age=0",
    },
  });
}
