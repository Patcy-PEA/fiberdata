-- CreateTable
CREATE TABLE "RevisionSharePartner" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,

    CONSTRAINT "RevisionSharePartner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RevisionSharePartner_customerId_idx" ON "RevisionSharePartner"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "RevisionSharePartner_revisionId_customerId_key" ON "RevisionSharePartner"("revisionId", "customerId");

-- AddForeignKey
ALTER TABLE "RevisionSharePartner" ADD CONSTRAINT "RevisionSharePartner_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "ContractRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionSharePartner" ADD CONSTRAINT "RevisionSharePartner_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
