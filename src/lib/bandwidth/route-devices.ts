import type { AssignDevice, RouteEnd } from "./load-routes";
import { DEFAULT_PORTS, NEW_DEVICE_PREFIX } from "./standard";

/** อุปกรณ์ที่เลือกวาง port ของเส้นทางได้ — role = ปลายที่ติดตั้ง (ต้นทาง/ปลายทาง) ว่าง = ไม่ได้อยู่ปลายเส้นทาง */
export type PickDevice = AssignDevice & { role: string };

/**
 * อุปกรณ์ของเส้นทาง: ปลายที่ผูกสถานที่แล้ว (+ อุปกรณ์ที่มี port ของเส้นทางนี้อยู่); ไม่มีปลายผูกเลย = อุปกรณ์ทั้งหมด (ไม่ให้ตัน)
 * วงจรมี port ทั้งสองปลาย: ปลายที่ผูกสถานที่แต่ยังไม่มีอุปกรณ์ (และมีสัญญาใช้) → Access Switch เริ่มต้นของปลายนั้น ระบบสร้างอุปกรณ์จริงตอนบันทึก port แรก (ensureRouteDeviceTx)
 */
export function pickableDevices({ ends, routePortDeviceIds, all, hasContracts, canEdit }: { ends: RouteEnd[]; routePortDeviceIds: string[]; all: AssignDevice[]; hasContracts: boolean; canEdit: boolean }): PickDevice[] {
  const linked = ends.some((e) => e.siteId);
  const real = (
    linked
      ? [
          ...ends.flatMap((e) => (e.siteId ? all.filter((d) => d.siteId === e.siteId).map((d) => ({ ...d, role: e.role as string })) : [])),
          // อุปกรณ์ที่ไม่ได้อยู่ที่ปลายเส้นทางแต่มี port ของเส้นทางนี้อยู่ (เช่น ผูกมือภายหลัง) ต้องเลือกดูได้
          ...all.filter((d) => routePortDeviceIds.includes(d.id)).map((d) => ({ ...d, role: "" })),
        ]
      : all.map((d) => ({ ...d, role: "" }))
  ).filter((d, i, a) => a.findIndex((x) => x.id === d.id) === i);
  if (!linked || !canEdit || !hasContracts) return real;
  const bare = ends.filter((e, i) => e.siteId && ends.findIndex((x) => x.siteId === e.siteId) === i && !all.some((d) => d.siteId === e.siteId));
  const virtual = bare.map((e) => ({ id: `${NEW_DEVICE_PREFIX}${e.siteId}`, name: "OT Switch", kind: "ACCESS_SWITCH" as const, siteId: e.siteId!, siteName: e.name, portCount: DEFAULT_PORTS.ACCESS_SWITCH, ports: [] as AssignDevice["ports"], role: e.role as string }));
  // เรียงตามปลาย (ต้นทาง → ปลายทาง) แล้วต่อด้วยอุปกรณ์ที่ไม่ได้อยู่ปลาย
  const rank = (d: PickDevice) => (d.role ? ends.findIndex((e) => e.role === d.role) : ends.length);
  return [...real, ...virtual].sort((a, b) => rank(a) - rank(b));
}
