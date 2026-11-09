import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { auditExtension } from "@/lib/audit/extension";

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  // การเขียนทุก model (ยกเว้น AuditLog/Notification) ต้องผ่าน auditedTransaction — ดู lib/audit
  return new PrismaClient({ adapter }).$extends(auditExtension);
}

export type DB = ReturnType<typeof createClient>;
/** transaction client ที่ได้ใน auditedTransaction */
export type TX = Parameters<Parameters<DB["$transaction"]>[0]>[0];

const globalForPrisma = globalThis as unknown as { prisma?: DB };

/** Prisma client ตัวเดียวทั้งแอป (กัน hot reload สร้าง connection ซ้ำตอน dev) */
export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
