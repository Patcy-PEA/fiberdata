-- ตารางคำนวณค่าบริการ: ค่าบริการเดิมที่ชำระไว้ เปลี่ยนจาก "ถึงเดือน" เป็นช่วงวันที่ (เริ่มนับ – สิ้นสุด)
-- ค่าเดิม (วันที่ 1 ของเดือน P) แปลงเป็นวันสุดท้ายของเดือนนั้น ความหมายคงเดิม
ALTER TABLE "Quotation" RENAME COLUMN "paidThroughMonth" TO "paidToDate";
UPDATE "Quotation" SET "paidToDate" = (date_trunc('month', "paidToDate") + interval '1 month - 1 day')::date WHERE "paidToDate" IS NOT NULL;
ALTER TABLE "Quotation" ADD COLUMN "paidFromDate" DATE;
