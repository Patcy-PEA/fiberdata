/**
 * คู่ port ของวงจร Bandwidth: หนึ่งวงจร = port ที่ต้นทาง ↔ port ที่ปลายทาง (สอง port ที่ pairKey เท่ากัน)
 * เส้นทางจุดเดียวใช้ port เดียวต่อวงจร ไม่มีการจับคู่
 */

export type PairPort = { id: string; portNo: number; deviceId: string; deviceName: string; siteId: string; siteName: string; pairKey: string | null; contractId: string | null; contractNo: string | null };
export type PortPair = { key: string; a: PairPort; z: PairPort };
export type RoutePairs = {
  pairs: PortPair[];
  /** port ต้นทาง/ปลายทางที่ยังไม่มีคู่ (เลือกจับคู่ได้) */
  openA: PairPort[];
  openZ: PairPort[];
};

const byPort = (x: PairPort, y: PairPort) => x.siteName.localeCompare(y.siteName, "th") || x.deviceName.localeCompare(y.deviceName, "th") || x.portNo - y.portNo;

/** แยก port ของเส้นทางเป็นคู่ที่ครบ + port ที่ยังไม่มีคู่ของแต่ละปลาย (port ที่ไม่ได้อยู่ปลายใดไม่นับ) */
export function routePairs(ports: PairPort[], originSiteId: string | null, destinationSiteId: string | null): RoutePairs {
  const groups = new Map<string, PairPort[]>();
  for (const p of ports) if (p.pairKey) groups.set(p.pairKey, [...(groups.get(p.pairKey) ?? []), p]);
  const pairs: PortPair[] = [];
  const paired = new Set<string>();
  for (const [key, g] of groups) {
    if (g.length !== 2) continue; // อีกปลายถูกล้าง/ย้ายเส้นทางไปแล้ว → ถือว่ายังไม่มีคู่
    const a = g.find((p) => p.siteId === originSiteId) ?? g[0];
    const z = g.find((p) => p !== a)!;
    pairs.push({ key, a, z });
    paired.add(a.id).add(z.id);
  }
  pairs.sort((x, y) => byPort(x.a, y.a));
  const open = ports.filter((p) => !paired.has(p.id));
  return {
    pairs,
    openA: open.filter((p) => p.siteId === originSiteId).sort(byPort),
    openZ: open.filter((p) => p.siteId === destinationSiteId).sort(byPort),
  };
}

/** ข้อความของ port ในรายการคู่ เช่น "สถานีไฟฟ้าบ้านผือ · OT Switch port 3" */
export const pairPortText = (p: Pick<PairPort, "siteName" | "deviceName" | "portNo">) => `${p.siteName} · ${p.deviceName} port ${p.portNo}`;
