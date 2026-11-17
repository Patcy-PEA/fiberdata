-- AlterTable: วันที่ติดตั้งอุปกรณ์ (ผู้กรอกเอง) — รายการเดิมใช้วันที่บันทึก (เวลาไทย) เป็นค่าเริ่มต้น
ALTER TABLE "SiteAsset" ADD COLUMN "installedAt" DATE;
UPDATE "SiteAsset" SET "installedAt" = ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok')::date;
ALTER TABLE "SiteAsset" ALTER COLUMN "installedAt" SET NOT NULL;

-- DropIndex
DROP INDEX "SiteAsset_siteId_createdAt_idx";

-- CreateIndex
CREATE INDEX "SiteAsset_siteId_installedAt_idx" ON "SiteAsset"("siteId", "installedAt");
