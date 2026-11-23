-- ไฟล์แนบของจุดท่อร้อยสาย
ALTER TABLE "Document" ADD COLUMN "conduitRouteId" TEXT;
CREATE INDEX "Document_conduitRouteId_idx" ON "Document"("conduitRouteId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_conduitRouteId_fkey" FOREIGN KEY ("conduitRouteId") REFERENCES "ConduitRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;
