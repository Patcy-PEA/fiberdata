import type { PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";
import { getStorage, newFileKey } from "@/lib/files/storage";

/** ตรวจ + เก็บไฟล์จากฟอร์ม (PDF/JPG/PNG ไม่เกิน 25 MB) — ชื่อไฟล์ของผู้ใช้ไม่ถูกใช้สร้าง key */
export async function storeUpload(file: FormDataEntryValue | null): Promise<{ upload: PendingUpload } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาเลือกไฟล์" };
  const check = validateUpload({ name: file.name, type: file.type, size: file.size });
  if (!check.ok) return { error: check.message };
  const key = newFileKey(check.ext);
  await getStorage().put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  return { upload: { key, fileName: file.name, mimeType: file.type, sizeBytes: file.size } };
}

/** ลบไฟล์จริงหลัง transaction commit/ย้อน — ไม่สำเร็จไม่ทำให้ action ล้ม (ไฟล์ค้างเก็บกวาดได้ด้วย files:cleanup) */
export const removeStoredFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));
