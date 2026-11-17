-- AlterTable
ALTER TABLE "Contract" ADD COLUMN "cancelledFrom" DATE,
ADD COLUMN "cancelRef" TEXT,
ADD COLUMN "coresReleasedAt" TIMESTAMP(3);
