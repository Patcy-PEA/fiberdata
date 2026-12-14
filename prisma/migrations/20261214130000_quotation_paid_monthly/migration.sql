-- ตารางคำนวณค่าบริการ: ค่าบริการเดิม/เดือนที่ผู้ใช้แก้เอง (ว่าง = ใช้ค่าจากสัญญา)
ALTER TABLE "Quotation" ADD COLUMN "paidMonthlyFee" DECIMAL(14,2);
