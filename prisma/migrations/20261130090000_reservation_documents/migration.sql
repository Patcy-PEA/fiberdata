-- เอกสารแนบของการจอง (Document.reservationId, nullable — ไม่ต้อง backfill)
ALTER TABLE "Document" ADD COLUMN "reservationId" TEXT;

CREATE INDEX "Document_reservationId_idx" ON "Document"("reservationId");

ALTER TABLE "Document" ADD CONSTRAINT "Document_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
