-- ใบเสนอค่าบริการ: ประเภท (สัญญาใหม่/ข้อตกลงแก้ไข/เอกสารแนบท้าย) + สัญญาเดิมที่เสนอแก้ไข + วันสิ้นสุดสัญญา (คำนวณหลักประกัน)
ALTER TABLE "Quotation" ADD COLUMN "revisionType" "RevisionType" NOT NULL DEFAULT 'ORIGINAL';
ALTER TABLE "Quotation" ADD COLUMN "baseContractId" TEXT;
ALTER TABLE "Quotation" ADD COLUMN "contractEnd" DATE;
CREATE INDEX "Quotation_baseContractId_idx" ON "Quotation"("baseContractId");
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_baseContractId_fkey" FOREIGN KEY ("baseContractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;
