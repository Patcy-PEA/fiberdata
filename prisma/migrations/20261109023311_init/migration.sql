-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('KBT', 'TECH', 'EXEC');

-- CreateEnum
CREATE TYPE "OrgUnit" AS ENUM ('KBT', 'KBK', 'KDS', 'FINANCE', 'KPR');

-- CreateEnum
CREATE TYPE "CustomerGroup" AS ENUM ('ELECTRICITY_USER', 'PARALLEL_GENERATOR', 'GOVERNMENT', 'OPERATOR', 'SPP', 'VSPP');

-- CreateEnum
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ContactRole" AS ENUM ('COORDINATOR', 'OPERATIONS', 'FINANCE', 'CONTRACT', 'SIGNATORY', 'WITNESS');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('ACTIVE', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "GuaranteeType" AS ENUM ('E_LG', 'PAPER');

-- CreateEnum
CREATE TYPE "RevisionType" AS ENUM ('ORIGINAL', 'AMENDMENT', 'ATTACHMENT_CHANGE');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('DARK_FIBER', 'SUBMARINE', 'OPGW', 'WAVELENGTH', 'BANDWIDTH', 'SITE', 'CONDUIT');

-- CreateEnum
CREATE TYPE "QuantityUnit" AS ENUM ('CORE', 'WAVELENGTH', 'MBPS', 'CABINET', 'SUBDUCT');

-- CreateEnum
CREATE TYPE "CableType" AS ENUM ('ADSS', 'FIG8', 'OPGW', 'SUBMARINE');

-- CreateEnum
CREATE TYPE "CoreStatus" AS ENUM ('PENDING', 'FREE', 'RESERVED', 'IN_USE', 'PEA_INTERNAL', 'FAULTY');

-- CreateEnum
CREATE TYPE "SubDuctStatus" AS ENUM ('FREE', 'RESERVED', 'IN_USE');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('CONTRACT', 'ANNEX', 'E_LG', 'OTDR_RESULT', 'LETTER', 'OTHER');

-- CreateTable
CREATE TABLE "Region" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "office" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "Region_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Province" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "defaultRegionId" TEXT NOT NULL,

    CONSTRAINT "Province_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DistrictRegionOverride" (
    "id" TEXT NOT NULL,
    "provinceId" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,

    CONSTRAINT "DistrictRegionOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateTable" (
    "id" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "cableTypes" "CableType"[],
    "customerGroup" "CustomerGroup",
    "rate" DECIMAL(12,2) NOT NULL,
    "unit" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "minRule" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "taxId" TEXT,
    "customerGroup" "CustomerGroup",
    "address" TEXT,
    "status" "CustomerStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerContact" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "ContactRole" NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL,
    "contractNo" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "signedDate" DATE,
    "startDate" DATE,
    "endDate" DATE,
    "autoRenewYears" INTEGER NOT NULL DEFAULT 3,
    "guaranteeAmount" DECIMAL(14,2),
    "guaranteeType" "GuaranteeType",
    "status" "ContractStatus" NOT NULL DEFAULT 'ACTIVE',
    "paymentDays" INTEGER NOT NULL DEFAULT 45,
    "lateInterestRate" DECIMAL(5,4) NOT NULL DEFAULT 0.15,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractRevision" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "revisionNo" INTEGER NOT NULL,
    "revisionType" "RevisionType" NOT NULL,
    "signedDate" DATE,
    "documentRefs" TEXT[],
    "totalContractValue" DECIMAL(14,2),
    "guaranteeAmount" DECIMAL(14,2),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionPhase" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "phaseNo" INTEGER NOT NULL,
    "effectiveStart" DATE,
    "effectiveEnd" DATE,
    "monthlyTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "RevisionPhase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceLineItem" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "cableType" "CableType",
    "origin" TEXT NOT NULL,
    "destination" TEXT,
    "quantity" DECIMAL(10,2),
    "quantityUnit" "QuantityUnit",
    "circuitCount" INTEGER,
    "coreNumbers" INTEGER[],
    "distanceKm" DECIMAL(10,3),
    "rate" DECIMAL(12,2),
    "monthlyAmount" DECIMAL(14,2) NOT NULL,
    "fiberSegmentId" TEXT,
    "note" TEXT,

    CONSTRAINT "ServiceLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiberSegment" (
    "id" TEXT NOT NULL,
    "nodeA" TEXT NOT NULL,
    "nodeB" TEXT NOT NULL,
    "cableType" "CableType",
    "fiberStandard" TEXT,
    "totalCores" INTEGER NOT NULL DEFAULT 24,
    "distanceKm" DECIMAL(10,3) NOT NULL,
    "regionId" TEXT,
    "province" TEXT,
    "district" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiberSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoreAssignment" (
    "id" TEXT NOT NULL,
    "segmentId" TEXT NOT NULL,
    "coreNumber" INTEGER,
    "status" "CoreStatus" NOT NULL DEFAULT 'FREE',
    "serviceLineItemId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoreAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoreLossRecord" (
    "id" TEXT NOT NULL,
    "coreAssignmentId" TEXT NOT NULL,
    "measuredAt" DATE NOT NULL,
    "lossDb" DECIMAL(6,2) NOT NULL,
    "documentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoreLossRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteCostShare" (
    "id" TEXT NOT NULL,
    "segmentId" TEXT,
    "conduitRouteId" TEXT,
    "serviceLineItemId" TEXT NOT NULL,
    "shareRatio" DECIMAL(9,6) NOT NULL,

    CONSTRAINT "RouteCostShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConduitRoute" (
    "id" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "distanceKm" DECIMAL(10,3) NOT NULL,
    "regionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConduitRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MainDuct" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "ductNo" INTEGER NOT NULL,

    CONSTRAINT "MainDuct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubDuct" (
    "id" TEXT NOT NULL,
    "mainDuctId" TEXT NOT NULL,
    "subductNo" INTEGER NOT NULL,
    "status" "SubDuctStatus" NOT NULL DEFAULT 'FREE',

    CONSTRAINT "SubDuct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuctBooking" (
    "id" TEXT NOT NULL,
    "subductId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "contractId" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuctBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteEquipment" (
    "id" TEXT NOT NULL,
    "serviceLineItemId" TEXT NOT NULL,
    "substation" TEXT NOT NULL,
    "equipmentName" TEXT NOT NULL,
    "ownerName" TEXT,
    "userName" TEXT,
    "installedDate" DATE,
    "rack" TEXT,
    "position" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "actor" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "field" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB,
    "reason" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipientUnit" "OrgUnit" NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "sendEmail" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "annexNo" INTEGER,
    "title" TEXT,
    "fileKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customerId" TEXT,
    "contractId" TEXT,
    "revisionId" TEXT,
    "ductBookingId" TEXT,
    "fiberSegmentId" TEXT,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Region_code_key" ON "Region"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Region_sortOrder_key" ON "Region"("sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Province_name_key" ON "Province"("name");

-- CreateIndex
CREATE UNIQUE INDEX "DistrictRegionOverride_provinceId_district_key" ON "DistrictRegionOverride"("provinceId", "district");

-- CreateIndex
CREATE INDEX "RateTable_serviceType_effectiveFrom_idx" ON "RateTable"("serviceType", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_taxId_key" ON "Customer"("taxId");

-- CreateIndex
CREATE INDEX "CustomerContact_customerId_idx" ON "CustomerContact"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "Contract_contractNo_key" ON "Contract"("contractNo");

-- CreateIndex
CREATE INDEX "Contract_customerId_idx" ON "Contract"("customerId");

-- CreateIndex
CREATE INDEX "Contract_status_endDate_idx" ON "Contract"("status", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "ContractRevision_contractId_revisionNo_key" ON "ContractRevision"("contractId", "revisionNo");

-- CreateIndex
CREATE UNIQUE INDEX "RevisionPhase_revisionId_phaseNo_key" ON "RevisionPhase"("revisionId", "phaseNo");

-- CreateIndex
CREATE INDEX "ServiceLineItem_serviceType_idx" ON "ServiceLineItem"("serviceType");

-- CreateIndex
CREATE INDEX "ServiceLineItem_fiberSegmentId_idx" ON "ServiceLineItem"("fiberSegmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceLineItem_phaseId_lineNo_key" ON "ServiceLineItem"("phaseId", "lineNo");

-- CreateIndex
CREATE INDEX "FiberSegment_regionId_idx" ON "FiberSegment"("regionId");

-- CreateIndex
CREATE INDEX "CoreAssignment_segmentId_status_idx" ON "CoreAssignment"("segmentId", "status");

-- CreateIndex
CREATE INDEX "CoreAssignment_serviceLineItemId_idx" ON "CoreAssignment"("serviceLineItemId");

-- CreateIndex
CREATE UNIQUE INDEX "CoreAssignment_segmentId_coreNumber_key" ON "CoreAssignment"("segmentId", "coreNumber");

-- CreateIndex
CREATE INDEX "CoreLossRecord_coreAssignmentId_measuredAt_idx" ON "CoreLossRecord"("coreAssignmentId", "measuredAt");

-- CreateIndex
CREATE INDEX "RouteCostShare_segmentId_idx" ON "RouteCostShare"("segmentId");

-- CreateIndex
CREATE INDEX "RouteCostShare_conduitRouteId_idx" ON "RouteCostShare"("conduitRouteId");

-- CreateIndex
CREATE UNIQUE INDEX "MainDuct_routeId_ductNo_key" ON "MainDuct"("routeId", "ductNo");

-- CreateIndex
CREATE UNIQUE INDEX "SubDuct_mainDuctId_subductNo_key" ON "SubDuct"("mainDuctId", "subductNo");

-- CreateIndex
CREATE INDEX "DuctBooking_subductId_idx" ON "DuctBooking"("subductId");

-- CreateIndex
CREATE INDEX "SiteEquipment_serviceLineItemId_idx" ON "SiteEquipment"("serviceLineItemId");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE INDEX "Notification_recipientUnit_readAt_idx" ON "Notification"("recipientUnit", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "Document_fileKey_key" ON "Document"("fileKey");

-- CreateIndex
CREATE INDEX "Document_contractId_idx" ON "Document"("contractId");

-- CreateIndex
CREATE INDEX "Document_revisionId_idx" ON "Document"("revisionId");

-- AddForeignKey
ALTER TABLE "Province" ADD CONSTRAINT "Province_defaultRegionId_fkey" FOREIGN KEY ("defaultRegionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistrictRegionOverride" ADD CONSTRAINT "DistrictRegionOverride_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "Province"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DistrictRegionOverride" ADD CONSTRAINT "DistrictRegionOverride_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerContact" ADD CONSTRAINT "CustomerContact_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractRevision" ADD CONSTRAINT "ContractRevision_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionPhase" ADD CONSTRAINT "RevisionPhase_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "ContractRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceLineItem" ADD CONSTRAINT "ServiceLineItem_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "RevisionPhase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceLineItem" ADD CONSTRAINT "ServiceLineItem_fiberSegmentId_fkey" FOREIGN KEY ("fiberSegmentId") REFERENCES "FiberSegment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiberSegment" ADD CONSTRAINT "FiberSegment_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoreAssignment" ADD CONSTRAINT "CoreAssignment_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "FiberSegment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoreAssignment" ADD CONSTRAINT "CoreAssignment_serviceLineItemId_fkey" FOREIGN KEY ("serviceLineItemId") REFERENCES "ServiceLineItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoreLossRecord" ADD CONSTRAINT "CoreLossRecord_coreAssignmentId_fkey" FOREIGN KEY ("coreAssignmentId") REFERENCES "CoreAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoreLossRecord" ADD CONSTRAINT "CoreLossRecord_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteCostShare" ADD CONSTRAINT "RouteCostShare_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "FiberSegment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteCostShare" ADD CONSTRAINT "RouteCostShare_conduitRouteId_fkey" FOREIGN KEY ("conduitRouteId") REFERENCES "ConduitRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteCostShare" ADD CONSTRAINT "RouteCostShare_serviceLineItemId_fkey" FOREIGN KEY ("serviceLineItemId") REFERENCES "ServiceLineItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConduitRoute" ADD CONSTRAINT "ConduitRoute_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MainDuct" ADD CONSTRAINT "MainDuct_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "ConduitRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubDuct" ADD CONSTRAINT "SubDuct_mainDuctId_fkey" FOREIGN KEY ("mainDuctId") REFERENCES "MainDuct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_subductId_fkey" FOREIGN KEY ("subductId") REFERENCES "SubDuct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteEquipment" ADD CONSTRAINT "SiteEquipment_serviceLineItemId_fkey" FOREIGN KEY ("serviceLineItemId") REFERENCES "ServiceLineItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "ContractRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_ductBookingId_fkey" FOREIGN KEY ("ductBookingId") REFERENCES "DuctBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_fiberSegmentId_fkey" FOREIGN KEY ("fiberSegmentId") REFERENCES "FiberSegment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────── Custom: AuditLog append-only (CLAUDE.md) ─────────
CREATE OR REPLACE FUNCTION audit_log_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_block_mutation();

CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_block_mutation();

-- ───────── Custom: range checks ─────────
ALTER TABLE "CoreAssignment" ADD CONSTRAINT core_number_positive CHECK ("coreNumber" IS NULL OR "coreNumber" >= 1);
ALTER TABLE "CoreAssignment" ADD CONSTRAINT core_pending_has_no_number CHECK ("status" = 'PENDING' OR "coreNumber" IS NOT NULL);
ALTER TABLE "FiberSegment" ADD CONSTRAINT total_cores_positive CHECK ("totalCores" >= 1);
ALTER TABLE "MainDuct" ADD CONSTRAINT duct_no_range CHECK ("ductNo" BETWEEN 1 AND 2);
ALTER TABLE "SubDuct" ADD CONSTRAINT subduct_no_range CHECK ("subductNo" BETWEEN 1 AND 3);
ALTER TABLE "RouteCostShare" ADD CONSTRAINT share_ratio_range CHECK ("shareRatio" > 0 AND "shareRatio" <= 1);
ALTER TABLE "RouteCostShare" ADD CONSTRAINT share_has_route CHECK ("segmentId" IS NOT NULL OR "conduitRouteId" IS NOT NULL);
ALTER TABLE "ContractRevision" ADD CONSTRAINT revision_no_nonneg CHECK ("revisionNo" >= 0);
ALTER TABLE "Document" ADD CONSTRAINT annex_no_range CHECK ("annexNo" IS NULL OR "annexNo" BETWEEN 1 AND 8);
