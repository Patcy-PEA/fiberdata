-- ตารางคำนวณค่าบริการ: เดือนเริ่มเรียกเก็บ / ชำระค่าบริการเดิมไว้ถึงเดือน (nullable ไม่กระทบข้อมูลเดิม)
ALTER TABLE "Quotation" ADD COLUMN "billingStartMonth" DATE,
ADD COLUMN "paidThroughMonth" DATE;
