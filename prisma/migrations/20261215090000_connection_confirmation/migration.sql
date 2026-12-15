-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('DRAFT', 'SENT', 'QUOTED');

-- CreateTable
CREATE TABLE "ConnectionConfirmation" (
    "id" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "provinceName" TEXT NOT NULL,
    "siteName" TEXT NOT NULL,
    "customerId" TEXT,
    "companyName" TEXT NOT NULL,
    "repName" TEXT NOT NULL,
    "repPhone" TEXT NOT NULL,
    "visitDate" DATE,
    "preparedDate" DATE NOT NULL,
    "certified" BOOLEAN NOT NULL DEFAULT false,
    "status" "ConnectionStatus" NOT NULL DEFAULT 'DRAFT',
    "sentAt" TIMESTAMP(3),
    "quotationId" TEXT,
    "peaSignerName" TEXT NOT NULL DEFAULT '',
    "peaSignerPosition" TEXT NOT NULL DEFAULT '',
    "peaSignDate" DATE,
    "peaSignatureKey" TEXT,
    "companySignerName" TEXT NOT NULL DEFAULT '',
    "companySignerPosition" TEXT NOT NULL DEFAULT '',
    "companySignDate" DATE,
    "companySignatureKey" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConnectionConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConnectionLine" (
    "id" TEXT NOT NULL,
    "confirmationId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "cableType" "CableType",
    "origin" TEXT NOT NULL,
    "destination" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "quantityUnit" "QuantityUnit" NOT NULL,
    "distanceKm" DECIMAL(10,3),
    "circuitCount" INTEGER,
    "identifiers" TEXT NOT NULL DEFAULT '',
    "note" TEXT,

    CONSTRAINT "ConnectionLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConnectionConfirmation_quotationId_key" ON "ConnectionConfirmation"("quotationId");

-- CreateIndex
CREATE INDEX "ConnectionConfirmation_status_idx" ON "ConnectionConfirmation"("status");

-- CreateIndex
CREATE INDEX "ConnectionConfirmation_regionId_idx" ON "ConnectionConfirmation"("regionId");

-- CreateIndex
CREATE INDEX "ConnectionConfirmation_customerId_idx" ON "ConnectionConfirmation"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "ConnectionLine_confirmationId_lineNo_key" ON "ConnectionLine"("confirmationId", "lineNo");

-- AddForeignKey
ALTER TABLE "ConnectionConfirmation" ADD CONSTRAINT "ConnectionConfirmation_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectionConfirmation" ADD CONSTRAINT "ConnectionConfirmation_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectionConfirmation" ADD CONSTRAINT "ConnectionConfirmation_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectionLine" ADD CONSTRAINT "ConnectionLine_confirmationId_fkey" FOREIGN KEY ("confirmationId") REFERENCES "ConnectionConfirmation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

