-- ใบเสนอรายละเอียดค่าบริการ (ก่อนทำสัญญา): Quotation → QuotationPhase → QuotationLine
-- CreateTable
CREATE TABLE "Quotation" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "letterNo" TEXT,
    "letterDate" DATE,
    "enclosureNo" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "contractId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationPhase" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "phaseNo" INTEGER NOT NULL,
    "effectiveStart" DATE,
    "effectiveEnd" DATE,
    "monthlyTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "QuotationPhase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotationLine" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "cableType" "CableType",
    "origin" TEXT NOT NULL,
    "destination" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "quantityUnit" "QuantityUnit" NOT NULL,
    "circuitCount" INTEGER,
    "distanceKm" DECIMAL(10,3),
    "rate" DECIMAL(12,2),
    "monthlyAmount" DECIMAL(14,2) NOT NULL,
    "manualAmount" DECIMAL(14,2),
    "sharedWith" TEXT[],
    "fiberSegmentId" TEXT,
    "conduitRouteId" TEXT,
    "bandwidthRouteId" TEXT,
    "note" TEXT,

    CONSTRAINT "QuotationLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Quotation_customerId_idx" ON "Quotation"("customerId");

-- CreateIndex
CREATE INDEX "Quotation_contractId_idx" ON "Quotation"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "QuotationPhase_quotationId_phaseNo_key" ON "QuotationPhase"("quotationId", "phaseNo");

-- CreateIndex
CREATE UNIQUE INDEX "QuotationLine_phaseId_lineNo_key" ON "QuotationLine"("phaseId", "lineNo");

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationPhase" ADD CONSTRAINT "QuotationPhase_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationLine" ADD CONSTRAINT "QuotationLine_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "QuotationPhase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

