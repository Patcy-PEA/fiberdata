-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "connectionId" TEXT;

-- CreateIndex
CREATE INDEX "Document_connectionId_idx" ON "Document"("connectionId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "ConnectionConfirmation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
