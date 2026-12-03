/** รูปโปรไฟล์: JPG/PNG ไม่เกิน 2 MB (pure) */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

export type AvatarCheck = { ok: true; ext: string } | { ok: false; message: string };

export function validateAvatar(f: { type: string; size: number }): AvatarCheck {
  if (f.size <= 0) return { ok: false, message: "ไฟล์ว่างเปล่า" };
  if (f.size > AVATAR_MAX_BYTES) return { ok: false, message: "รูปใหญ่เกิน 2 MB" };
  const ext = Object.hasOwn(AVATAR_TYPES, f.type) ? AVATAR_TYPES[f.type] : undefined;
  if (!ext) return { ok: false, message: "รองรับเฉพาะไฟล์ JPG หรือ PNG" };
  return { ok: true, ext };
}
