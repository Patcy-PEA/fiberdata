-- ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ) ของ port กฟภ. — เพิ่มอย่างเดียว แถวเดิมเป็น NULL
-- AlterTable
ALTER TABLE "BandwidthPort" ADD COLUMN     "ownerUnit" TEXT;
