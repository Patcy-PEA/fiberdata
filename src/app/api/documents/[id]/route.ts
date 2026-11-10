import { db } from "@/lib/db";
import { contentDisposition, getStorage } from "@/lib/files/storage";

function notFound(message: string, withBody: boolean) {
  return withBody ? Response.json({ message }, { status: 404 }) : new Response(null, { status: 404 });
}

async function serve(req: Request, id: string, withBody: boolean) {
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) return notFound("ไม่พบเอกสาร", withBody);
  const storage = getStorage();
  // HEAD ใช้เช็กว่าไฟล์ยังอยู่ — อ่านแค่ขนาด/ชนิด ไม่อ่านทั้งไฟล์
  const file = withBody ? await storage.get(doc.fileKey) : await storage.stat(doc.fileKey);
  if (!file) return notFound("ไม่พบไฟล์", withBody);
  const size = "data" in file ? file.data.byteLength : file.size;
  const download = new URL(req.url).searchParams.has("download");
  return new Response("data" in file ? Buffer.from(file.data) : null, {
    headers: {
      "content-type": file.mimeType,
      "content-length": String(size),
      "content-disposition": contentDisposition(doc.fileName, download),
      "cache-control": "private, max-age=0",
    },
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return serve(req, (await params).id, true);
}

export async function HEAD(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return serve(req, (await params).id, false);
}
