-- สถานะ port: เพิ่ม ชำรุด (FAULTY) และ จอง (RESERVED) — เพิ่มอย่างเดียว แถวเดิมทั้งหมดเป็น IN_USE (ownerType เดิมคงอยู่)
-- CreateEnum
CREATE TYPE "BandwidthPortStatus" AS ENUM ('IN_USE', 'RESERVED', 'FAULTY');

-- AlterTable
ALTER TABLE "BandwidthPort" ADD COLUMN     "status" "BandwidthPortStatus" NOT NULL DEFAULT 'IN_USE',
ALTER COLUMN "ownerType" DROP NOT NULL;
