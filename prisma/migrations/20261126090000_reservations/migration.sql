-- การจอง core (Fiber) / port (Bandwidth) ก่อนมีสัญญา — Reservation + reservationId ที่ CoreAssignment / BandwidthPort
-- CreateEnum
CREATE TYPE "ReservationKind" AS ENUM ('FIBER', 'BANDWIDTH');

-- CreateEnum
CREATE TYPE "ReservationOrgKind" AS ENUM ('INTERNAL', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('OPEN', 'LINKED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Reservation" (
    "id" TEXT NOT NULL,
    "kind" "ReservationKind" NOT NULL,
    "requesterName" TEXT NOT NULL,
    "phone" TEXT,
    "orgKind" "ReservationOrgKind" NOT NULL,
    "orgName" TEXT NOT NULL,
    "customerId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'OPEN',
    "contractId" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "CoreAssignment" ADD COLUMN "reservationId" TEXT;

-- AlterTable
ALTER TABLE "BandwidthPort" ADD COLUMN "reservationId" TEXT;

-- CreateIndex
CREATE INDEX "Reservation_kind_status_idx" ON "Reservation"("kind", "status");

-- CreateIndex
CREATE INDEX "CoreAssignment_reservationId_idx" ON "CoreAssignment"("reservationId");

-- CreateIndex
CREATE INDEX "BandwidthPort_reservationId_idx" ON "BandwidthPort"("reservationId");

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoreAssignment" ADD CONSTRAINT "CoreAssignment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BandwidthPort" ADD CONSTRAINT "BandwidthPort_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
