export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const ACCEPTED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export type UploadCheck = { ok: true; ext: string } | { ok: false; message: string };

/** ตรวจไฟล์ก่อนเก็บ — ชื่อไฟล์ของผู้ใช้ไม่ถูกใช้สร้าง key */
export function validateUpload(f: { name: string; type: string; size: number }): UploadCheck {
  if (f.size <= 0) return { ok: false, message: "ไฟล์ว่างเปล่า" };
  if (f.size > MAX_UPLOAD_BYTES) return { ok: false, message: "ไฟล์ใหญ่เกิน 25 MB" };
  const ext = Object.hasOwn(ACCEPTED_TYPES, f.type) ? ACCEPTED_TYPES[f.type] : undefined;
  if (!ext) return { ok: false, message: "รองรับเฉพาะไฟล์ PDF, JPG, PNG" };
  return { ok: true, ext };
}
