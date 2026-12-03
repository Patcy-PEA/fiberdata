-- หมวดแจ้งเตือนที่หน่วยงานปิดรับ
CREATE TABLE "NotificationMute" (
    "id" TEXT NOT NULL,
    "unit" "OrgUnit" NOT NULL,
    "category" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationMute_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "NotificationMute_unit_category_key" ON "NotificationMute"("unit", "category");
