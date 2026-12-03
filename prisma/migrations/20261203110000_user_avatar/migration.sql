-- รูปโปรไฟล์ของผู้ใช้
CREATE TABLE "UserAvatar" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserAvatar_userId_key" ON "UserAvatar"("userId");
CREATE UNIQUE INDEX "UserAvatar_fileKey_key" ON "UserAvatar"("fileKey");
