/**
 * ชื่อการใช้งาน port แนะนำตามมาตรฐาน กฟภ. — เป็นคำแนะนำบนหน้าจอเท่านั้น ไม่บันทึกเป็นข้อมูล port (ผู้ใช้ยืนยัน)
 * Router: ตารางติดหน้าตู้ 16 port (สถานีไฟฟ้า / สำนักงานการไฟฟ้า)
 * Access Switch (OT Switch): ข้อ 2.1.2 การกำหนดช่องสัญญาณ 48 ports
 */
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

const FUTURE = "ระบบงานในอนาคต";
const IT = "ระบบเครือข่ายคอมพิวเตอร์ to IT Switch";
/** [สถานีไฟฟ้า, สำนักงานการไฟฟ้า] ของ port 1–16 */
const ROUTER: [string, string][] = [
  ["CSCS/SCPS (Redundant)", FUTURE],
  [IT, IT],
  ["Access Switch (OT Switch) Link I", "Access Switch (OT Switch) Link I"],
  ["WRL Mar Master", "WRL Mar Master"],
  ["Teleprotection", FUTURE],
  ["Unmanned Substation", FUTURE],
  ["INMS", "INMS"],
  [FUTURE, FUTURE],
  ["CSCS/SCPS (Main)", FUTURE],
  [FUTURE, FUTURE],
  ["Access Switch (OT Switch) Link II", "Access Switch (OT Switch) Link II"],
  ["Protection Management System (PMS)", "Protection Management System (PMS)"],
  ["Under Ground", "Under Ground"],
  [FUTURE, "CCTV for กฟฟ.จุดรวมงาน"],
  ["Engineering Workstation System (EWS/SCPS)", FUTURE],
  ["Advanced Metering Infrastructure (AMI)", "Advanced Metering Infrastructure (AMI)"],
];

/** [port แรก, port สุดท้าย, ระบบ, with Surge Protection] */
const SWITCH: [number, number, string, boolean][] = [
  [1, 2, "Digital Fault Recorder (DFR)", true],
  [3, 4, "Partial Discharge Online Monitoring (PDOM)", true],
  [5, 6, "Battery Monitoring System (BMS)", true],
  [7, 12, "Digital Power Meter (DPM)", true],
  [13, 16, "Teleprotection", false],
  [17, 18, "Digital Radio", false],
  [19, 20, "Network Packet Capture & Analyzer", false],
  [21, 22, "Cyber Security Monitoring System (OT Log Collector)", false],
  [23, 26, "DCN for Communication Equipment (DWDM, Amplifier, Rectifier, Multiplexer, Etc.)", true],
  [27, 30, "DCN for Communication Equipment (DWDM, Amplifier, Rectifier, Multiplexer, Etc.)", false],
  [31, 32, "NMS for Communication Equipment", false],
  [33, 40, "CSCS/SCPS for Non-PEA (SPP & VSPP)", false],
  [41, 42, "Power Transformer Monitoring", false],
  [43, 44, "Weather Station", false],
  [45, 46, "รองรับระบบงานในอนาคต", false],
  [47, 48, "Up Link to IP Access Router", false],
];

export type PortHint = { label: string; /** เลข port ชุดที่สอง (ในวงเล็บของตารางมาตรฐาน) */ alt: number | null; surge: boolean };

/** ชื่อการใช้งานแนะนำของ port — null เมื่อไม่ได้ใช้มาตรฐาน หรือ port เกินตารางมาตรฐาน */
export function portHint(device: { kind: BandwidthDeviceKind; standard: boolean; atOffice: boolean }, portNo: number): PortHint | null {
  if (!device.standard) return null;
  if (device.kind === "ROUTER") {
    const row = ROUTER[portNo - 1];
    return row ? { label: row[device.atOffice ? 1 : 0], alt: portNo > 8 ? portNo - 8 : null, surge: false } : null;
  }
  const row = SWITCH.find(([a, b]) => a <= portNo && portNo <= b);
  return row ? { label: row[2], alt: portNo > 32 ? portNo - 32 : null, surge: row[3] } : null;
}

/** สรุปชนิดอุปกรณ์ เช่น "Router 1 · Access Switch 2" */
export function deviceSummary(devices: { kind: BandwidthDeviceKind }[]) {
  const n = (k: BandwidthDeviceKind) => devices.filter((d) => d.kind === k).length;
  return (["ROUTER", "ACCESS_SWITCH"] as const)
    .filter(n)
    .map((k) => `${DEVICE_KIND_LABEL[k].replace(" (OT Switch)", "")} ${n(k)}`)
    .join(" · ");
}
