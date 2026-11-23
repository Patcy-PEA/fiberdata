/**
 * ตรวจและแปลงข้อมูลจากฟอร์มจุด/เส้นทางท่อร้อยสาย (pure — มี unit test)
 * ปลายทางว่าง = จุดเดียว
 */
import { normNode } from "@/lib/contracts/routes";

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };
type Source = { get(name: string): unknown };

export type RouteInput = {
  origin: string;
  destination: string | null;
  /** string ของ Decimal (km) ทศนิยมไม่เกิน 3 ตำแหน่ง */
  distanceKm: string;
  /** action ตรวจว่ามีอยู่จริง; ว่าง = หาเขตจากจังหวัด/อำเภอ */
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
  mainDucts: 1 | 2;
};

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const orNull = (s: string) => (s === "" ? null : s);

export function parseRoute(src: Source): Parsed<RouteInput> {
  const errors: FieldErrors = {};
  const origin = text(src, "origin");
  const destination = orNull(text(src, "destination"));
  if (!origin) errors.origin = "กรุณาระบุชื่อจุด/ต้นทาง";
  else if (origin.length > 200) errors.origin = "ยาวเกิน 200 ตัวอักษร";
  if (destination && destination.length > 200) errors.destination = "ยาวเกิน 200 ตัวอักษร";
  else if (destination && origin && normNode(origin) === normNode(destination)) errors.destination = "ปลายทางต้องไม่ซ้ำกับต้นทาง";

  const kmRaw = text(src, "distanceKm").replace(/,/g, "");
  if (!kmRaw) errors.distanceKm = "กรุณาระบุระยะทาง";
  else if (!/^\d{1,7}(\.\d{1,3})?$/.test(kmRaw)) errors.distanceKm = "ระยะทางต้องเป็นตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง";

  const mainRaw = text(src, "mainDucts");
  const mainDucts = mainRaw === "1" ? 1 : mainRaw === "2" ? 2 : null;
  if (!mainDucts) errors.mainDucts = "จำนวนท่อใหญ่ต้องเป็น 1 หรือ 2";

  const province = orNull(text(src, "province"));
  const district = orNull(text(src, "district"));
  if (province && province.length > 100) errors.province = "ยาวเกิน 100 ตัวอักษร";
  if (district && district.length > 100) errors.district = "ยาวเกิน 100 ตัวอักษร";
  const noteRaw = src.get("note");
  const note = orNull(typeof noteRaw === "string" ? noteRaw.trim() : "");
  if (note && note.length > 1000) errors.note = "หมายเหตุยาวเกิน 1,000 ตัวอักษร";

  if (Object.keys(errors).length || !mainDucts) return { ok: false, errors };
  return { ok: true, data: { origin, destination, distanceKm: kmRaw, regionId: orNull(text(src, "regionId")), province, district, note, mainDucts } };
}
