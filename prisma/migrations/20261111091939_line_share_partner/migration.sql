-- CreateTable
CREATE TABLE "LineSharePartner" (
    "id" TEXT NOT NULL,
    "lineItemId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,

    CONSTRAINT "LineSharePartner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LineSharePartner_customerId_idx" ON "LineSharePartner"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "LineSharePartner_lineItemId_customerId_key" ON "LineSharePartner"("lineItemId", "customerId");

-- AddForeignKey
ALTER TABLE "LineSharePartner" ADD CONSTRAINT "LineSharePartner_lineItemId_fkey" FOREIGN KEY ("lineItemId") REFERENCES "ServiceLineItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineSharePartner" ADD CONSTRAINT "LineSharePartner_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
