-- เหตุผล/ผู้ใช้ของสถานะ core ที่ กบท. ตั้งเอง
ALTER TABLE "CoreAssignment" ADD COLUMN "statusReason" TEXT,
ADD COLUMN "usedBy" TEXT;

-- วันที่ทดสอบของไฟล์ผล OTDR
ALTER TABLE "Document" ADD COLUMN "measuredAt" DATE;

-- ค้นเอกสารของเส้นทาง
CREATE INDEX "Document_fiberSegmentId_idx" ON "Document"("fiberSegmentId");
