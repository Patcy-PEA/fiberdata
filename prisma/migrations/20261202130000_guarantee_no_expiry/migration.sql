-- หลักประกันไม่มีวันหมดอายุ (เช่น เงินสดที่ไม่กำหนดอายุ)
ALTER TABLE "ContractGuarantee" ALTER COLUMN "validTo" DROP NOT NULL;
