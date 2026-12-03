import "server-only";
import { db } from "@/lib/db";

/** URL รูปโปรไฟล์ของผู้ใช้ (มี ?v= ให้เบราว์เซอร์โหลดใหม่หลังเปลี่ยนรูป) หรือ null = ใช้ชื่อย่อหน่วยงาน */
export async function loadAvatarSrc(userId: string): Promise<string | null> {
  const row = await db.userAvatar.findUnique({ where: { userId }, select: { updatedAt: true } });
  return row ? `/api/avatar?v=${row.updatedAt.getTime()}` : null;
}
