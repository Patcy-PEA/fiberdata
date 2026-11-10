/**
 * ลบไฟล์ในที่เก็บที่ไม่มี Document อ้างอิงและเก่ากว่า 24 ชม.: npm run files:cleanup
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { orphanKeys } from "@/lib/documents/orphans";
import { getStorage } from "@/lib/files/storage";

async function main() {
  const storage = getStorage();
  const stored = await storage.list();
  const referenced = new Set((await db.document.findMany({ select: { fileKey: true } })).map((d) => d.fileKey));
  const orphans = orphanKeys(stored, referenced, new Date());
  for (const key of orphans) await storage.delete(key);
  console.log(`ลบไฟล์ที่ไม่ได้ใช้ ${orphans.length} ไฟล์ (จากทั้งหมด ${stored.length})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
