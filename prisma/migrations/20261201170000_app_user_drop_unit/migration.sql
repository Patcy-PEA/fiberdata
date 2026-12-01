-- AlterTable: หน่วยรับแจ้งเตือนคิดจาก role แล้ว ไม่ต้องเก็บคอลัมน์ unit
ALTER TABLE "AppUser" DROP COLUMN "unit";
