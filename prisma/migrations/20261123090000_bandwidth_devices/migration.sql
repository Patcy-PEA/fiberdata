-- Bandwidth: อุปกรณ์ (Router / Access Switch) ในสถานที่ + การใช้งาน port (ผูกสัญญาด้วย contractId + ต้นทาง/ปลายทาง)
-- CreateEnum
CREATE TYPE "BandwidthDeviceKind" AS ENUM ('ROUTER', 'ACCESS_SWITCH');

-- CreateEnum
CREATE TYPE "BandwidthServiceType" AS ENUM ('L3VPN', 'L2VPN_P2P', 'L2VPN_MP', 'OTHER');

-- CreateTable
CREATE TABLE "BandwidthDevice" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "kind" "BandwidthDeviceKind" NOT NULL,
    "name" TEXT NOT NULL,
    "standard" BOOLEAN NOT NULL DEFAULT true,
    "atOffice" BOOLEAN NOT NULL DEFAULT false,
    "portCount" INTEGER NOT NULL,
    "note" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BandwidthDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BandwidthPort" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "portNo" INTEGER NOT NULL,
    "ownerType" "AssetOwnerType" NOT NULL,
    "ownerCustomerId" TEXT,
    "ownerName" TEXT,
    "contractId" TEXT,
    "lineOrigin" TEXT,
    "lineDestination" TEXT,
    "serviceType" "BandwidthServiceType",
    "serviceTypeOther" TEXT,
    "note" TEXT,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BandwidthPort_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BandwidthDevice_siteId_idx" ON "BandwidthDevice"("siteId");

-- CreateIndex
CREATE INDEX "BandwidthPort_contractId_idx" ON "BandwidthPort"("contractId");

-- CreateIndex
CREATE INDEX "BandwidthPort_ownerCustomerId_idx" ON "BandwidthPort"("ownerCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "BandwidthPort_deviceId_portNo_key" ON "BandwidthPort"("deviceId", "portNo");

-- AddForeignKey
ALTER TABLE "BandwidthDevice" ADD CONSTRAINT "BandwidthDevice_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthPort" ADD CONSTRAINT "BandwidthPort_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "BandwidthDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthPort" ADD CONSTRAINT "BandwidthPort_ownerCustomerId_fkey" FOREIGN KEY ("ownerCustomerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthPort" ADD CONSTRAINT "BandwidthPort_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

