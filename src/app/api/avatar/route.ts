import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertSafeKey, getStorage } from "@/lib/files/storage";

/** รูปโปรไฟล์ของผู้ใช้ปัจจุบันเท่านั้น */
export async function GET() {
  const user = await getCurrentUser();
  const row = await db.userAvatar.findUnique({ where: { userId: user.id }, select: { fileKey: true, mimeType: true } });
  if (!row) return Response.json({ message: "ไม่พบรูป" }, { status: 404 });
  assertSafeKey(row.fileKey);
  const file = await getStorage().get(row.fileKey);
  if (!file) return Response.json({ message: "ไม่พบรูป" }, { status: 404 });
  return new Response(Buffer.from(file.data), {
    headers: { "content-type": row.mimeType, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
  });
}
