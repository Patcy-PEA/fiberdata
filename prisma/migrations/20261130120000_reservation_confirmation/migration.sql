-- การยืนยันการจองโดย กบข./กดส. (เพิ่มอย่างเดียว; ใบที่มีอยู่ = รอยืนยัน ไม่ต้อง backfill)
ALTER TYPE "ReservationStatus" ADD VALUE 'CONFIRMED';

ALTER TABLE "Reservation" ADD COLUMN "confirmedAt" TIMESTAMP(3),
ADD COLUMN "confirmedBy" TEXT,
ADD COLUMN "decisionNote" TEXT;
