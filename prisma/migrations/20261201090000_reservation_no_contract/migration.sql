-- ใบภายนอกที่ยืนยันแล้วแต่ไม่ต้องทำสัญญา (บริษัทใช้ core/port โดยไม่อยู่ในกลุ่มที่ต้องมีสัญญา) — เพิ่ม 2 คอลัมน์ ใบเดิม = false
ALTER TABLE "Reservation" ADD COLUMN "noContract" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Reservation" ADD COLUMN "noContractReason" TEXT;
