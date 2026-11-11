/** ไฟล์แนบหลายไฟล์ในฟอร์มสัญญา — เดาประเภทเอกสารจากชื่อไฟล์ (pure, ใช้ฝั่ง client) */
import type { DocumentKind } from "@/generated/prisma/enums";

/**
 * ประเภทตั้งต้นของไฟล์ที่เพิ่งอัปโหลด — ผู้ใช้เปลี่ยนเองได้เสมอ
 * - ชื่อบอกชัด (ผนวก / e-LG / OTDR / จดหมาย·หนังสือ) → ประเภทนั้น (ผนวกเอาเลขจากชื่อถ้ามี 1–8)
 * - ไม่บอก: ไฟล์แรกของฉบับ → ค่าตั้งต้นตามประเภทการแก้ไข (สัญญา / จดหมาย), ไฟล์ถัดไป → อื่น ๆ
 */
export function guessKind(fileName: string, isFirst: boolean, fallback: DocumentKind): { kind: DocumentKind; annexNo: string } {
  const n = fileName.toLowerCase();
  const annex = n.match(/(?:ผนวก|annex)\s*[-_.]?\s*(\d)/);
  if (annex || n.includes("ผนวก") || n.includes("annex")) {
    const no = annex && Number(annex[1]) >= 1 && Number(annex[1]) <= 8 ? annex[1] : "1";
    return { kind: "ANNEX", annexNo: no };
  }
  if (/e[\s_-]?lg|หนังสือค้ำ/.test(n)) return { kind: "E_LG", annexNo: "" };
  if (n.includes("otdr")) return { kind: "OTDR_RESULT", annexNo: "" };
  if (n.includes("จดหมาย") || n.includes("หนังสือ")) return { kind: "LETTER", annexNo: "" };
  return { kind: isFirst ? fallback : "OTHER", annexNo: "" };
}
