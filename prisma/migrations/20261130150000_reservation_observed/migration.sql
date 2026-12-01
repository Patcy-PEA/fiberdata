-- พบว่าหน่วยงานภายนอกใช้อยู่แล้ว (ใบยืนยันแล้วทันที) — เพิ่มคอลัมน์เดียว ใบเดิม = false
ALTER TABLE "Reservation" ADD COLUMN "observed" BOOLEAN NOT NULL DEFAULT false;
