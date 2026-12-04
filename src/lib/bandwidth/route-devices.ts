import type { AssignDevice, RouteEnd } from "./load-routes";
import { DEFAULT_PORTS, NEW_DEVICE_PREFIX } from "./standard";

/** อุปกรณ์ที่เลือกวาง port ของเส้นทางได้ — role = ปลายที่ติดตั้ง (ต้นทาง/ปลายทาง) ว่าง = ไม่ได้อยู่ปลายเส้นทาง */
export type PickDevice = AssignDevice & { role: string };

/**
 * อุปกรณ์ของเส้นทาง: ปลายที่ผูกสถานที่แล้ว (+ อุปกรณ์ที่มี port ของเส้นทางนี้อยู่); ไม่มีปลายผูกเลย = อุปกรณ์ทั้งหมด (ไม่ให้ตัน)
 * ยังไม่มีอุปกรณ์แต่มีสัญญาใช้ (ลูกค้าต่อที่ OT Switch) → Access Switch เริ่มต้น ระบบสร้างอุปกรณ์จริงตอนบันทึก port แรก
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
  const defaultEnd = canEdit && hasContracts && real.length === 0 ? ends.find((e) => e.siteId) : undefined;
  if (!defaultEnd) return real;
  return [{ id: `${NEW_DEVICE_PREFIX}${defaultEnd.siteId}`, name: "OT Switch", kind: "ACCESS_SWITCH" as const, siteId: defaultEnd.siteId!, siteName: defaultEnd.name, portCount: DEFAULT_PORTS.ACCESS_SWITCH, ports: [] as AssignDevice["ports"], role: defaultEnd.role as string }];
}
