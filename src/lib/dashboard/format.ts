import { formatBaht, type MoneyInput, D } from "@/lib/billing";

export const MONTHS_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export const toBE = (ceYear: number) => ceYear + 543;
export const toCE = (beYear: number) => beYear - 543;

/** YYYY-MM (ค.ศ.) จากปี พ.ศ. + เดือน 1–12 */
export const ymOf = (beYear: number, month: number) => `${toCE(beYear)}-${String(month).padStart(2, "0")}`;

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS_TH[m - 1]} ${toBE(y)}`;
}

/** เต็มจำนวนทศนิยม 2 ตำแหน่ง หน่วยภาษาไทย เช่น "2,000,000.50 บาท" */
export const fmtBahtTh = (v: MoneyInput) => `${formatBaht(v)} บาท`;
/** ย่อแบบไทย: ≥ 1 ล้าน → "2.53 ล้านบาท"; น้อยกว่านั้นแสดงเต็ม "240,000.00 บาท" */
export function fmtShortTh(v: MoneyInput): string {
  const n = D(v).toNumber();
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} ล้านบาท`;
  return fmtBahtTh(v);
}
export const fmtInt = (n: number) => n.toLocaleString("en-US");
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export const ROLE_UNIT: Record<string, string> = { KBT: "กบท.", TECH: "กบข./กดส.", EXEC: "ผู้บริหาร" };

export const CUSTOMER_GROUP_LABEL: Record<string, string> = {
  ELECTRICITY_USER: "ผู้ใช้ไฟฟ้า",
  PARALLEL_GENERATOR: "ผู้ใช้ไฟฟ้าขนานเครื่อง",
  GOVERNMENT: "หน่วยงานภาครัฐ",
  OPERATOR: "Operator",
  SPP: "SPP",
  VSPP: "VSPP",
};

export const ENTITY_LABEL: Record<string, string> = {
  Customer: "บริษัท",
  CustomerContact: "ผู้ประสานงาน",
  Contract: "สัญญา",
  Quotation: "ใบเสนอค่าบริการ",
  QuotationPhase: "ระยะของใบเสนอ",
  QuotationLine: "รายการค่าบริการในใบเสนอ",
  ContractRevision: "การแก้ไขสัญญา",
  RevisionPhase: "ระยะของสัญญา",
  ServiceLineItem: "รายการบริการ",
  FiberSegment: "เส้นทาง",
  CoreAssignment: "สถานะ core",
  CoreLossRecord: "ผลทดสอบ OTDR",
  ConduitRoute: "เส้นทางท่อ",
  SubDuct: "ท่อย่อย",
  DuctBooking: "การจองท่อย่อย",
  SiteEquipment: "อุปกรณ์ในสถานี",
  Site: "สถานที่",
  SiteAsset: "ทรัพย์สินในสถานที่",
  RateTable: "อัตราค่าบริการ",
  Document: "เอกสาร",
  Reservation: "การจอง",
  BandwidthDevice: "อุปกรณ์ Bandwidth",
  BandwidthPort: "port ของอุปกรณ์",
  BandwidthRoute: "เส้นทาง Bandwidth",
};

export const FIELD_LABEL: Record<string, string> = {
  reservationId: "การจองที่ผูกอยู่",
  status: "สถานะ",
  coreNumber: "หมายเลข core",
  rate: "อัตรา",
  effectiveFrom: "วันที่มีผล",
  effectiveTo: "วันที่สิ้นสุด",
  monthlyAmount: "ค่าบริการต่อเดือน",
  monthlyTotal: "ค่าบริการรวมต่อเดือน",
  guaranteeAmount: "หลักประกัน",
  endDate: "วันสิ้นสุดสัญญา",
  startDate: "วันเริ่มสัญญา",
  companyName: "ชื่อบริษัท",
  address: "ที่อยู่",
  quantity: "จำนวน",
  distanceKm: "ระยะทาง (km)",
  origin: "ต้นทาง",
  destination: "ปลายทาง",
  paymentDays: "ระยะชำระ (วัน)",
  statusReason: "เหตุผลของสถานะ",
  nodeA: "ต้นทาง",
  nodeB: "ปลายทาง",
  serviceLineItemId: "สัญญาที่ใช้ core",
  usedBy: "ผู้ใช้งาน",
  totalCores: "จำนวน core",
  deletedAt: "ลบเส้นทาง",
  provinceId: "จังหวัด",
  regionId: "เขต",
  customerGroup: "กลุ่มบริษัท",
  name: "ชื่อ",
  nameKey: "ชื่อ (สำหรับจับคู่)",
  province: "จังหวัด",
  district: "อำเภอ",
  mapUrl: "ลิงก์แผนที่",
  latitude: "ละติจูด",
  longitude: "ลองจิจูด",
  maintenanceNote: "รายละเอียดการบำรุงรักษา",
  maintenanceUpdatedAt: "เวลาแก้ไขการบำรุงรักษา",
  maintenanceUpdatedBy: "ผู้แก้ไขการบำรุงรักษา",
  detail: "รายละเอียด",
  ownerType: "เจ้าของทรัพย์สิน",
  ownerCustomerId: "บริษัทเจ้าของทรัพย์สิน",
  ownerName: "ชื่อเจ้าของทรัพย์สิน",
  installedAt: "วันที่ติดตั้งอุปกรณ์",
  siteId: "สถานที่",
  requesterName: "ผู้ขอจอง",
  phone: "เบอร์ติดต่อ",
  orgName: "หน่วยงาน",
  reason: "เหตุผล",
};

/** แปลงค่าใน AuditLog (Json) เป็นข้อความสั้น */
export function auditValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(auditValue).join(", ");
  const o = v as Record<string, unknown>;
  if (typeof o.label === "string") return o.label;
  return JSON.stringify(v);
}
