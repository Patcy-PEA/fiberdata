-- AlterTable: ชื่อกองของผู้ยืนยันข้อมูลแต่ละฝั่ง
ALTER TABLE "ConnectionConfirmation" ADD COLUMN "peaSignerDivision" TEXT NOT NULL DEFAULT '',
ADD COLUMN "companySignerDivision" TEXT NOT NULL DEFAULT '';
