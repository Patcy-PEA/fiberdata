/** ป้ายภาษาไทยของท่อร้อยสาย (ใช้ได้ทั้ง server และ client) */
import type { SubDuctStatus } from "@/generated/prisma/enums";

export const SUBDUCT_STATUS_LABEL: Record<SubDuctStatus, string> = { FREE: "ว่าง", RESERVED: "จอง", IN_USE: "ใช้งาน" };

export const MAIN_DUCT_OPTIONS = [1, 2] as const;
export const SUBDUCTS_PER_MAIN = 3;
