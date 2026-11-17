-- สถานที่ติดตั้งอุปกรณ์ (1 สถานีไฟฟ้า = 1 สถานที่) + ทรัพย์สินที่เขตบันทึก + ไฟล์ของสถานที่
-- CreateEnum
CREATE TYPE "AssetOwnerType" AS ENUM ('PEA', 'CUSTOMER', 'OTHER');

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "siteAssetId" TEXT,
ADD COLUMN     "siteId" TEXT;

-- AlterTable
ALTER TABLE "ServiceLineItem" ADD COLUMN     "siteId" TEXT;

-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "regionId" TEXT,
    "province" TEXT,
    "district" TEXT,
    "mapUrl" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "maintenanceNote" TEXT,
    "maintenanceUpdatedAt" TIMESTAMP(3),
    "maintenanceUpdatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteAsset" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "detail" TEXT,
    "ownerType" "AssetOwnerType" NOT NULL,
    "ownerCustomerId" TEXT,
    "ownerName" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Site_nameKey_key" ON "Site"("nameKey");

-- CreateIndex
CREATE INDEX "Site_regionId_idx" ON "Site"("regionId");

-- CreateIndex
CREATE INDEX "SiteAsset_siteId_createdAt_idx" ON "SiteAsset"("siteId", "createdAt");

-- CreateIndex
CREATE INDEX "Document_siteId_idx" ON "Document"("siteId");

-- CreateIndex
CREATE INDEX "Document_siteAssetId_idx" ON "Document"("siteAssetId");

-- CreateIndex
CREATE INDEX "ServiceLineItem_siteId_idx" ON "ServiceLineItem"("siteId");

-- AddForeignKey
ALTER TABLE "ServiceLineItem" ADD CONSTRAINT "ServiceLineItem_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteAsset" ADD CONSTRAINT "SiteAsset_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteAsset" ADD CONSTRAINT "SiteAsset_ownerCustomerId_fkey" FOREIGN KEY ("ownerCustomerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_siteAssetId_fkey" FOREIGN KEY ("siteAssetId") REFERENCES "SiteAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ผูกรายการบริการ SITE เดิมกับสถานที่: สร้าง Site จากชื่อสถานที่ (origin) ที่ normalize แล้ว
-- (ตัดช่องว่างหัวท้าย ยุบช่องว่างซ้อน ตัวพิมพ์เล็ก — เหมือน normNode ใน src/lib/contracts/routes.ts)
-- เขตเริ่มต้น = เขตของสัญญาฉบับล่าสุดที่ใช้สถานที่นั้น; เวลาเป็น UTC แบบเดียวกับที่ Prisma เก็บ (TIMESTAMP ไม่มี time zone)
INSERT INTO "Site" ("id", "name", "nameKey", "regionId", "createdAt", "updatedAt")
SELECT DISTINCT ON (k.key)
  'site' || substr(md5(k.key), 1, 21), k.name, k.key, c."regionId", now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
FROM (
  SELECT li."id", regexp_replace(btrim(li."origin"), '\s+', ' ', 'g') AS name,
         lower(regexp_replace(btrim(li."origin"), '\s+', ' ', 'g')) AS key, r."contractId", r."revisionNo"
  FROM "ServiceLineItem" li
  JOIN "RevisionPhase" p ON p."id" = li."phaseId"
  JOIN "ContractRevision" r ON r."id" = p."revisionId"
  -- ข้ามชื่อในวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" = ยังไม่รู้ชื่อสถานที่ ไม่ใช่สถานที่จริง
  WHERE li."serviceType" = 'SITE' AND btrim(li."origin") <> '' AND btrim(li."origin") NOT LIKE '(%)'
) k
JOIN "Contract" c ON c."id" = k."contractId"
ORDER BY k.key, k."revisionNo" DESC, c."regionId" NULLS LAST;

UPDATE "ServiceLineItem" li SET "siteId" = s."id"
FROM "Site" s
WHERE li."serviceType" = 'SITE' AND s."nameKey" = lower(regexp_replace(btrim(li."origin"), '\s+', ' ', 'g'));
