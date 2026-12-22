-- สถานที่: ซ่อน (soft delete) เมื่อมีสัญญา/ไฟล์/อุปกรณ์อ้างถึง
ALTER TABLE "Site" ADD COLUMN "deletedAt" TIMESTAMP(3);
