-- สัญญามีได้หลายเขต, บริษัทมีได้หลายเขต/หลายจังหวัด — แทนคอลัมน์เดี่ยวด้วยตารางเชื่อม (many-to-many)
-- คัดลอกค่าเดิมเข้าตารางเชื่อมก่อนลบคอลัมน์ ไม่ทำให้ข้อมูลหาย

-- CreateTable
CREATE TABLE "_CustomerToRegion" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CustomerToRegion_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_CustomerToProvince" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CustomerToProvince_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ContractToRegion" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ContractToRegion_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_CustomerToRegion_B_index" ON "_CustomerToRegion"("B");

-- CreateIndex
CREATE INDEX "_CustomerToProvince_B_index" ON "_CustomerToProvince"("B");

-- CreateIndex
CREATE INDEX "_ContractToRegion_B_index" ON "_ContractToRegion"("B");

-- AddForeignKey
ALTER TABLE "_CustomerToRegion" ADD CONSTRAINT "_CustomerToRegion_A_fkey" FOREIGN KEY ("A") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CustomerToRegion" ADD CONSTRAINT "_CustomerToRegion_B_fkey" FOREIGN KEY ("B") REFERENCES "Region"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CustomerToProvince" ADD CONSTRAINT "_CustomerToProvince_A_fkey" FOREIGN KEY ("A") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CustomerToProvince" ADD CONSTRAINT "_CustomerToProvince_B_fkey" FOREIGN KEY ("B") REFERENCES "Province"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ContractToRegion" ADD CONSTRAINT "_ContractToRegion_A_fkey" FOREIGN KEY ("A") REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ContractToRegion" ADD CONSTRAINT "_ContractToRegion_B_fkey" FOREIGN KEY ("B") REFERENCES "Region"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- คัดลอกค่าเดิม
INSERT INTO "_CustomerToRegion" ("A", "B") SELECT "id", "regionId" FROM "Customer" WHERE "regionId" IS NOT NULL;
INSERT INTO "_CustomerToProvince" ("A", "B") SELECT "id", "provinceId" FROM "Customer" WHERE "provinceId" IS NOT NULL;
INSERT INTO "_ContractToRegion" ("A", "B") SELECT "id", "regionId" FROM "Contract" WHERE "regionId" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "Contract" DROP CONSTRAINT "Contract_regionId_fkey";

-- DropForeignKey
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_provinceId_fkey";

-- DropForeignKey
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_regionId_fkey";

-- AlterTable
ALTER TABLE "Contract" DROP COLUMN "regionId";

-- AlterTable
ALTER TABLE "Customer" DROP COLUMN "provinceId",
DROP COLUMN "regionId";
