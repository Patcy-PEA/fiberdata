-- ราชบุรีทั้งจังหวัดย้ายไปอยู่ กฟก.3 (เดิม: บ้านโป่ง → กฟก.3, อำเภออื่น → กฟต.1)
UPDATE "Province"
SET "defaultRegionId" = (SELECT "id" FROM "Region" WHERE "code" = 'กฟก.3')
WHERE "name" = 'ราชบุรี' AND EXISTS (SELECT 1 FROM "Region" WHERE "code" = 'กฟก.3');

DELETE FROM "DistrictRegionOverride"
WHERE "provinceId" IN (SELECT "id" FROM "Province" WHERE "name" = 'ราชบุรี');
