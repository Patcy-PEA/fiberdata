"use server";

import { refresh } from "next/cache";
import type { FormState } from "@/app/(app)/customers/actions";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { validateAvatar } from "@/lib/profile/avatar";

/** เปลี่ยนรูปโปรไฟล์ของผู้ใช้ปัจจุบัน — เขียน audit ใน transaction เดียวกับแถว UserAvatar */
export async function saveAvatar(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: "กรุณาเลือกรูป" } };
  const check = validateAvatar({ type: file.type, size: file.size });
  if (!check.ok) return { errors: { file: check.message } };

  const key = newFileKey(check.ext);
  const storage = getStorage();
  await storage.put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  const data = { fileKey: key, mimeType: file.type, sizeBytes: file.size };
  let oldKey: string | null = null;
  try {
    await auditedTransaction({ actor: user.id, role: user.role, unit: user.unit }, async (tx) => {
      const cur = await tx.userAvatar.findUnique({ where: { userId: user.id }, select: { fileKey: true } });
      oldKey = cur?.fileKey ?? null;
      await tx.userAvatar.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    });
  } catch (e) {
    console.error("saveAvatar failed", e);
    await storage.delete(key).catch(() => {});
    return { message: "บันทึกรูปไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
  }
  if (oldKey) await storage.delete(oldKey).catch((e: unknown) => console.error("ลบรูปเดิมไม่สำเร็จ", e));
  refresh();
  return { ok: true };
}
