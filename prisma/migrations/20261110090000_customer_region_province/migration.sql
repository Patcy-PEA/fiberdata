-- เขต/จังหวัดของลูกค้า (กรอกเอง, ไม่บังคับ)
-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "provinceId" TEXT,
ADD COLUMN     "regionId" TEXT;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE SET NULL ON UPDATE CASCADE;
