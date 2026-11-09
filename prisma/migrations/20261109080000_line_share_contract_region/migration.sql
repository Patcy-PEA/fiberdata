-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "regionId" TEXT;

-- AlterTable
ALTER TABLE "ServiceLineItem" ADD COLUMN     "shareRatio" DECIMAL(9,6);

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;
