-- ทะเบียนเส้นทาง Bandwidth: ตาราง BandwidthRoute + ผูกรายการบริการ (ServiceLineItem) และ port (BandwidthPort) — เพิ่มอย่างเดียว ไม่แตะข้อมูลเดิม
-- AlterTable
ALTER TABLE "BandwidthPort" ADD COLUMN     "routeId" TEXT;

-- AlterTable
ALTER TABLE "ServiceLineItem" ADD COLUMN     "bandwidthRouteId" TEXT;

-- CreateTable
CREATE TABLE "BandwidthRoute" (
    "id" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT,
    "originSiteId" TEXT,
    "destinationSiteId" TEXT,
    "regionId" TEXT,
    "province" TEXT,
    "district" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "BandwidthRoute_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BandwidthPort_routeId_idx" ON "BandwidthPort"("routeId");

-- CreateIndex
CREATE INDEX "ServiceLineItem_bandwidthRouteId_idx" ON "ServiceLineItem"("bandwidthRouteId");

-- AddForeignKey
ALTER TABLE "ServiceLineItem" ADD CONSTRAINT "ServiceLineItem_bandwidthRouteId_fkey" FOREIGN KEY ("bandwidthRouteId") REFERENCES "BandwidthRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthPort" ADD CONSTRAINT "BandwidthPort_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "BandwidthRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthRoute" ADD CONSTRAINT "BandwidthRoute_originSiteId_fkey" FOREIGN KEY ("originSiteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthRoute" ADD CONSTRAINT "BandwidthRoute_destinationSiteId_fkey" FOREIGN KEY ("destinationSiteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthRoute" ADD CONSTRAINT "BandwidthRoute_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;
