import { getCurrentUser } from "@/lib/auth";
import { assertSafeKey, getStorage } from "@/lib/files/storage";

async function serve(segments: string[], withBody: boolean) {
  const user = await getCurrentUser();
  if (user.role !== "KBT") {
    return Response.json({ message: "ไม่มีสิทธิ์เข้าถึง" }, { status: 403 });
  }
  const key = segments.join("/");
  try {
    assertSafeKey(key);
  } catch {
    return Response.json({ message: "ไม่พบไฟล์" }, { status: 404 });
  }
  const storage = getStorage();
  const file = withBody ? await storage.get(key) : await storage.stat(key);
  if (!file) return Response.json({ message: "ไม่พบไฟล์" }, { status: 404 });
  return new Response("data" in file ? Buffer.from(file.data) : null, {
    headers: {
      "content-type": file.mimeType,
      "content-length": String("data" in file ? file.data.byteLength : file.size),
      "content-disposition": "inline",
      "cache-control": "private, max-age=0",
    },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  return serve((await params).key, true);
}

export async function HEAD(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  return serve((await params).key, false);
}
