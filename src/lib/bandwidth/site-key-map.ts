import type { DB, TX } from "@/lib/db";

/** siteKey ของชื่อหลัก/ชื่ออื่นของสถานที่ → id สถานที่ (ใช้จับคู่ชื่อต้นทาง/ปลายทางของเส้นทางกับสถานที่) */
export async function siteKeyMap(client: TX | DB): Promise<Map<string, string>> {
  const sites = await client.site.findMany({ select: { id: true, nameKey: true, aliases: { select: { nameKey: true } } } });
  return new Map(sites.flatMap((s) => [s.nameKey, ...s.aliases.map((a) => a.nameKey)].map((k) => [k, s.id] as const)));
}
