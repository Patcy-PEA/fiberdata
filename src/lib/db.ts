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

const globalForPrisma = globalThis as unknown as { prisma?: DB; prismaClass?: typeof PrismaClient };

/**
 * Prisma client ตัวเดียวทั้งแอป (กัน hot reload สร้าง connection ซ้ำตอน dev)
 * — แต่ถ้า `prisma generate` ใหม่ (เพิ่มคอลัมน์/migration) คลาสเปลี่ยน → สร้าง client ใหม่
 *   ไม่งั้น dev server จะใช้ schema เก่าจนกว่าจะ restart ("Unknown argument ...")
 */
const cached = globalForPrisma.prismaClass === PrismaClient ? globalForPrisma.prisma : undefined;
if (!cached && globalForPrisma.prisma) void globalForPrisma.prisma.$disconnect().catch(() => {});

export const db = cached ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
  globalForPrisma.prismaClass = PrismaClient;
}
