-- หมายเหตุใต้ตารางของแต่ละประเภทบริการในใบเสนอ (JSON: serviceType → ข้อความ)
ALTER TABLE "QuotationPhase" ADD COLUMN "sectionNotes" JSONB NOT NULL DEFAULT '{}';
