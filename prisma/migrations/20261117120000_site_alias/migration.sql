-- ชื่ออื่นของสถานที่ (รวมสถานที่ที่ซ้ำ) + คู่ที่ยืนยันว่าไม่ใช่ที่เดียวกัน
-- จับคู่ชื่อแบบใหม่ (ไม่สนเว้นวรรค/คำย่อ) และรวมสถานที่เดิมที่ซ้ำ: npm run sites:dedupe
-- CreateTable
CREATE TABLE "SiteAlias" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteDistinctPair" (
    "id" TEXT NOT NULL,
    "siteAId" TEXT NOT NULL,
    "siteBId" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteDistinctPair_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SiteAlias_nameKey_key" ON "SiteAlias"("nameKey");

-- CreateIndex
CREATE INDEX "SiteAlias_siteId_idx" ON "SiteAlias"("siteId");

-- CreateIndex
CREATE UNIQUE INDEX "SiteDistinctPair_siteAId_siteBId_key" ON "SiteDistinctPair"("siteAId", "siteBId");

-- AddForeignKey
ALTER TABLE "SiteAlias" ADD CONSTRAINT "SiteAlias_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

