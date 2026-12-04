/** ค่าคงที่และป้ายของอุปกรณ์/port Bandwidth */
import type { AssetOwnerType, BandwidthDeviceKind, BandwidthServiceType } from "@/generated/prisma/enums";

export const DEVICE_KIND_LABEL: Record<BandwidthDeviceKind, string> = { ROUTER: "Router", ACCESS_SWITCH: "Access Switch (OT Switch)" };
/** deviceId ของอุปกรณ์ที่ยังไม่มีในระบบ: `new:<siteId>` = สร้าง Access Switch ค่าเริ่มต้นที่สถานที่นั้นตอนกำหนด port ครั้งแรก */
export const NEW_DEVICE_PREFIX = "new:";

export const DEFAULT_PORTS: Record<BandwidthDeviceKind, number> = { ROUTER: 16, ACCESS_SWITCH: 48 };
export const MAX_PORTS = 256;

export const SERVICE_TYPE_LABEL: Record<BandwidthServiceType, string> = {
  L3VPN: "L3VPN",
  L2VPN_P2P: "L2VPN Point-to-Point",
  L2VPN_MP: "L2VPN Multi-Point",
  OTHER: "อื่น ๆ",
};
export const SERVICE_TYPES = Object.keys(SERVICE_TYPE_LABEL) as BandwidthServiceType[];

export const PORT_OWNER_LABEL: Record<AssetOwnerType, string> = { CUSTOMER: "คู่สัญญา", PEA: "ระบบงาน กฟภ.", OTHER: "อื่น ๆ" };

/** สรุปชนิดอุปกรณ์ เช่น "Router 1 · Access Switch 2" */
export function deviceSummary(devices: { kind: BandwidthDeviceKind }[]) {
  const n = (k: BandwidthDeviceKind) => devices.filter((d) => d.kind === k).length;
  return (["ROUTER", "ACCESS_SWITCH"] as const)
    .filter(n)
    .map((k) => `${DEVICE_KIND_LABEL[k].replace(" (OT Switch)", "")} ${n(k)}`)
    .join(" · ");
}
