-- ไฟล์รายละเอียดของหลักประกันแต่ละรายการ
ALTER TABLE "Document" ADD COLUMN "guaranteeId" TEXT;
CREATE INDEX "Document_guaranteeId_idx" ON "Document"("guaranteeId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_guaranteeId_fkey" FOREIGN KEY ("guaranteeId") REFERENCES "ContractGuarantee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
