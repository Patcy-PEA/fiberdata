-- ท่อร้อยสาย: ปลายทางไม่บังคับ (จุดเดียว), ที่ตั้ง, ซ่อนแทนลบ, รอระบุ (DuctBooking ไม่มีท่อย่อย), รายการบริการผูกจุดท่อ
ALTER TABLE "ConduitRoute" ALTER COLUMN "destination" DROP NOT NULL;
ALTER TABLE "ConduitRoute" ADD COLUMN "province" TEXT, ADD COLUMN "district" TEXT, ADD COLUMN "note" TEXT, ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "ServiceLineItem" ADD COLUMN "conduitRouteId" TEXT;
CREATE INDEX "ServiceLineItem_conduitRouteId_idx" ON "ServiceLineItem"("conduitRouteId");
ALTER TABLE "ServiceLineItem" ADD CONSTRAINT "ServiceLineItem_conduitRouteId_fkey" FOREIGN KEY ("conduitRouteId") REFERENCES "ConduitRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DuctBooking" ADD COLUMN "routeId" TEXT, ADD COLUMN "serviceLineItemId" TEXT;
UPDATE "DuctBooking" b SET "routeId" = m."routeId" FROM "SubDuct" s JOIN "MainDuct" m ON m."id" = s."mainDuctId" WHERE s."id" = b."subductId";
ALTER TABLE "DuctBooking" ALTER COLUMN "routeId" SET NOT NULL;
ALTER TABLE "DuctBooking" ALTER COLUMN "subductId" DROP NOT NULL;
CREATE INDEX "DuctBooking_routeId_idx" ON "DuctBooking"("routeId");
CREATE INDEX "DuctBooking_serviceLineItemId_idx" ON "DuctBooking"("serviceLineItemId");
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "ConduitRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DuctBooking" ADD CONSTRAINT "DuctBooking_serviceLineItemId_fkey" FOREIGN KEY ("serviceLineItemId") REFERENCES "ServiceLineItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
