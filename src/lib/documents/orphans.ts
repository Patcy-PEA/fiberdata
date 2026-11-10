const MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** ไฟล์ในที่เก็บที่ไม่มี Document อ้างอิง และเก่ากว่า 24 ชม. (กันลบไฟล์ที่เพิ่งอัปโหลดแต่ยังไม่ได้บันทึกฟอร์ม) */
export function orphanKeys(stored: { key: string; modifiedAt: Date }[], referenced: Set<string>, now: Date): string[] {
  return stored.filter((f) => !referenced.has(f.key) && now.getTime() - f.modifiedAt.getTime() > MIN_AGE_MS).map((f) => f.key);
}
