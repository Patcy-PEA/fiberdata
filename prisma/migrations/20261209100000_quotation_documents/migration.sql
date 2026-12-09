-- ไฟล์เอกสารแนบของใบเสนอค่าบริการ (Document.quotationId; ลบใบเสนอ = ลบแถวเอกสาร ไฟล์ค้างเก็บกวาดด้วย files:cleanup)
ALTER TABLE "Document" ADD COLUMN "quotationId" TEXT;
CREATE INDEX "Document_quotationId_idx" ON "Document"("quotationId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
