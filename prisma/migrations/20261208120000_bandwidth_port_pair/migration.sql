-- คู่ port ของวงจร (ต้นทาง ↔ ปลายทาง): สอง port ที่ pairKey เท่ากัน = หนึ่งวงจร
ALTER TABLE "BandwidthPort" ADD COLUMN "pairKey" TEXT;

CREATE INDEX "BandwidthPort_pairKey_idx" ON "BandwidthPort"("pairKey");
