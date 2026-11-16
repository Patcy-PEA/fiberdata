-- เส้นทางที่ลบแล้วแต่สัญญาฉบับเก่ายังอ้างถึง: ซ่อนแทนการลบแถว
ALTER TABLE "FiberSegment" ADD COLUMN "deletedAt" TIMESTAMP(3);
