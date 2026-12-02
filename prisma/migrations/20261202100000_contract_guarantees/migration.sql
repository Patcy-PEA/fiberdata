-- AlterEnum
ALTER TYPE "DocumentKind" ADD VALUE 'GUARANTEE';

-- CreateTable
CREATE TABLE "ContractGuarantee" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "type" "GuaranteeType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE NOT NULL,
    "note" TEXT,

    CONSTRAINT "ContractGuarantee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContractGuarantee_revisionId_idx" ON "ContractGuarantee"("revisionId");
CREATE INDEX "ContractGuarantee_validTo_idx" ON "ContractGuarantee"("validTo");

-- AddForeignKey
ALTER TABLE "ContractGuarantee" ADD CONSTRAINT "ContractGuarantee_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "ContractRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
