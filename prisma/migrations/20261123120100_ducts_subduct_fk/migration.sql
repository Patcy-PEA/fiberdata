-- ลบท่อย่อยที่มีการจองอยู่ต้องไม่ทำให้การจองกลายเป็น "รอระบุ" เงียบ ๆ
ALTER TABLE "DuctBooking" DROP CONSTRAINT "DuctBooking_subductId_fkey";
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_subductId_fkey" FOREIGN KEY ("subductId") REFERENCES "SubDuct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
