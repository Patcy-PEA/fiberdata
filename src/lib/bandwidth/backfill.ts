/**
 * ย้ายข้อมูลเดิมเข้าทะเบียนเส้นทาง Bandwidth (รันซ้ำได้):
 * - รายการ BANDWIDTH ที่ยังไม่มี bandwidthRouteId → จัดกลุ่มด้วย bandwidthRouteKey (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์)
 *   ใช้เส้นทางเดิมที่ key ตรง (ไม่ซ่อนก่อน, แล้วค่อยกู้ที่ซ่อน) ไม่เช่นนั้นสร้างใหม่ด้วยชื่อของรายการที่เก่าสุดของ key
 * - port ที่ยังไม่มี routeId แต่มี contractId + lineOrigin → จับคู่กับเส้นทางที่รายการของสัญญานั้น (ทุกฉบับ) ชี้อยู่
 * เขียนทีละแถวผ่าน tx เพื่อให้ audit log ครบ; port ที่จับคู่ไม่ได้คง routeId = null (ไม่ลบ)
 * unmatchedPorts = จำนวน port ที่ยังจับคู่ไม่ได้ ณ จบรอบนี้ (รันซ้ำจึงได้ตัวเลขเดิมจนกว่าข้อมูลจะถูกแก้)
 */
import type { TX } from "@/lib/db";
import { siteKey } from "@/lib/sites/validate";
import { siteKeyMap } from "./site-key-map";
import { bandwidthRouteKey, findBandwidthRoute } from "./route-key";

export async function backfillBandwidthRoutesTx(tx: TX): Promise<{ routes: number; lines: number; ports: number; unmatchedPorts: number }> {
  const lines = await tx.serviceLineItem.findMany({
    where: { serviceType: "BANDWIDTH", bandwidthRouteId: null },
    orderBy: [{ phase: { revision: { contract: { createdAt: "asc" } } } }, { phase: { revision: { contractId: "asc" } } }, { phase: { revision: { revisionNo: "asc" } } }, { phase: { phaseNo: "asc" } }, { lineNo: "asc" }],
    select: { id: true, origin: true, destination: true, phase: { select: { revision: { select: { contract: { select: { contractNo: true, regions: { select: { id: true } } } } } } } } },
  });

  const existing = await tx.bandwidthRoute.findMany({ select: { id: true, origin: true, destination: true, deletedAt: true } });
  const live = existing.filter((r) => !r.deletedAt);
  const hidden = existing.filter((r) => r.deletedAt);
  const sites = await siteKeyMap(tx);
  const idByKey = new Map<string, string>();
  let routes = 0;

  for (const l of lines) {
    const key = bandwidthRouteKey(l.origin, l.destination);
    let id = idByKey.get(key);
    if (!id) {
      const hit = findBandwidthRoute(live, l.origin, l.destination) ?? findBandwidthRoute(hidden, l.origin, l.destination);
      if (hit) {
        id = hit.id;
        if (hit.deletedAt) await tx.bandwidthRoute.update({ where: { id }, data: { deletedAt: null } });
      } else {
        const c = l.phase.revision.contract;
        const created = await tx.bandwidthRoute.create({
          data: {
            origin: l.origin,
            destination: l.destination,
            originSiteId: sites.get(siteKey(l.origin)) ?? null,
            destinationSiteId: l.destination ? (sites.get(siteKey(l.destination)) ?? null) : null,
            regionId: c.regions.length === 1 ? c.regions[0].id : null, // หลายเขต = ไม่รู้ว่าเขตไหน
            note: `สร้างจากสัญญา ${c.contractNo} (ย้ายข้อมูลเดิม)`,
          },
          select: { id: true },
        });
        id = created.id;
        routes++;
      }
      idByKey.set(key, id);
    }
    await tx.serviceLineItem.update({ where: { id: l.id }, data: { bandwidthRouteId: id } });
  }

  const ports = await tx.bandwidthPort.findMany({ where: { routeId: null, contractId: { not: null }, lineOrigin: { not: null } }, select: { id: true, contractId: true, lineOrigin: true, lineDestination: true } });
  const contractIds = [...new Set(ports.map((p) => p.contractId!))];
  const owned = await tx.serviceLineItem.findMany({
    where: { serviceType: "BANDWIDTH", bandwidthRouteId: { not: null }, phase: { revision: { contractId: { in: contractIds } } } },
    select: { bandwidthRoute: { select: { id: true, origin: true, destination: true } }, phase: { select: { revision: { select: { contractId: true } } } } },
  });
  const byContract = new Map<string, { id: string; origin: string; destination: string | null }[]>();
  for (const o of owned) {
    const list = byContract.get(o.phase.revision.contractId) ?? [];
    if (o.bandwidthRoute && !list.some((r) => r.id === o.bandwidthRoute!.id)) list.push(o.bandwidthRoute);
    byContract.set(o.phase.revision.contractId, list);
  }

  let moved = 0;
  for (const p of ports) {
    const hit = findBandwidthRoute(byContract.get(p.contractId!) ?? [], p.lineOrigin!, p.lineDestination);
    if (!hit) continue;
    await tx.bandwidthPort.update({ where: { id: p.id }, data: { routeId: hit.id } });
    moved++;
  }

  return { routes, lines: lines.length, ports: moved, unmatchedPorts: ports.length - moved };
}
