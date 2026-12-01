-- AlterTable: ชื่อกอง (พิมพ์อิสระ) — เพิ่มคอลัมน์พร้อมค่าเริ่มต้นชั่วคราว แล้วเอา default ออกให้ตรงกับ schema
ALTER TABLE "AppUser" ADD COLUMN "unitName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AppUser" ALTER COLUMN "unitName" DROP DEFAULT;
