/**
 * ตรวจและแปลงข้อมูลจากฟอร์มสถานที่ / ทรัพย์สิน / การบำรุงรักษา (pure — มี unit test)
 */
import type { AssetOwnerType } from "@/generated/prisma/enums";
import { normNode } from "@/lib/contracts/routes";
import { parseDmyBE } from "@/lib/contracts/validate";

export type FieldErrors = Partial<Record<string, string>>;
export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

type Source = { get(name: string): unknown };

const text = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
};
const textBlock = (src: Source, name: string) => {
  const v = src.get(name);
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
};
const orNull = (s: string) => (s === "" ? null : s);

const AREA_PREFIX: Record<string, string> = { กลาง: "กฟก", ตะวันออกเฉียงเหนือ: "กฟฉ", ใต้: "กฟต", เหนือ: "กฟน" };

/**
 * คีย์จับคู่ชื่อสถานที่ — ชื่อที่ต่างกันแค่เว้นวรรค ตัวพิมพ์ หรือคำย่อ ถือเป็นสถานที่เดียวกัน
 * - ตัดเว้นวรรคทั้งหมด (ภาษาไทยเว้นวรรคไม่แน่นอน เช่น "สถานีไฟฟ้า ปิ่นทอง 1" = "สถานีไฟฟ้าปิ่นทอง 1")
 * - สถานีไฟฟ้า / สฟ. → สฟฟ., จังหวัด → จ., อำเภอ → อ.
 * - การไฟฟ้าส่วนภูมิภาค เขต 1 (ภาคกลาง) → กฟก.1 (ฉ/ต/น ตามภาค)
 * ใช้ทั้งตอนสร้างสถานที่และผูกรายการบริการ SITE ในสัญญา
 */
export function siteKey(name: string): string {
  return normNode(name)
    .replace(/\s+/g, "")
    .replace(/(?:การไฟฟ้าส่วนภูมิภาค|กฟภ\.?)เขต(\d+)\(ภาค(ตะวันออกเฉียงเหนือ|กลาง|ใต้|เหนือ)\)/g, (_, n: string, area: string) => `${AREA_PREFIX[area]}.${n}`)
    .replace(/สถานีไฟฟ้า/g, "สฟฟ.")
    .replace(/สฟฟ?\./g, "สฟฟ.")
    .replace(/จังหวัด/g, "จ.")
    .replace(/อำเภอ/g, "อ.");
}

/** ส่วนที่ไม่ใช่ชื่อเฉพาะ — ไม่นับตอนเทียบว่าชื่อหนึ่งอยู่ในอีกชื่อ */
const GENERIC = /^(?:สฟฟ\.|จ\.|อ\.)/;

/**
 * อาจเป็นสถานที่เดียวกัน (ให้ผู้ใช้ตัดสินใจรวมเอง): คีย์หนึ่งอยู่ในอีกคีย์ เช่น "สฟฟ.บ้านใหม่" กับ "สฟฟ.บ้านใหม่1",
 * "กฟก.1จ.อยุธยา" กับ "ศูนย์ควบคุมฯกฟก.1จ.อยุธยา" — แต่เลขต่างกัน ("บ้านใหม่1" กับ "บ้านใหม่2", "บึง1" กับ "บึง13") ไม่นับ
 */
export function maybeSameSite(a: string, b: string): boolean {
  if (a === b) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.replace(GENERIC, "").length < 4) return false;
  let at = long.indexOf(short);
  while (at >= 0) {
    const before = long[at - 1];
    const after = long[at + short.length];
    // ต่อท้าย/นำหน้าด้วยตัวเลข = เลขสถานีคนละเลข
    const digitClash = (/\d$/.test(short) && after !== undefined && /\d/.test(after)) || (/^\d/.test(short) && before !== undefined && /\d/.test(before));
    if (!digitClash) return true;
    at = long.indexOf(short, at + 1);
  }
  return false;
}

/** ชื่อในวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" = ยังไม่รู้ชื่อสถานที่ ไม่ผูกเป็นสถานที่ */
export const isPlaceholderSite = (name: string): boolean => {
  const s = name.trim();
  return s === "" || (s.startsWith("(") && s.endsWith(")"));
};

// ───────────── Google Map ─────────────

export type MapInput = { mapUrl: string | null; latitude: string | null; longitude: string | null };

const COORDS = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
/** พิกัดในลิงก์ Google Maps: /@lat,lng หรือ ?q= / query= / ll= lat,lng */
const URL_COORDS = [/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d{1,2}(?:\.\d+)?)(?:,|%2C)\s*(-?\d{1,3}(?:\.\d+)?)/i, /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/];
const MAP_HOSTS = /^(?:www\.)?(?:google\.[a-z.]+|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl)$/i;

/** ปัดพิกัดเป็นทศนิยม 6 ตำแหน่ง (Decimal(9,6) ≈ 10 ซม.) */
const fix6 = (n: number) => n.toFixed(6).replace(/\.?0+$/, "");

function coords(lat: string, lng: string): { latitude: string; longitude: string } | null {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { latitude: fix6(a), longitude: fix6(b) };
}

/**
 * ช่อง "Google Map" รับได้ 2 แบบ: พิกัด "14.9930, 103.1029" หรือลิงก์ Google Maps
 * ลิงก์ที่มีพิกัดในตัวจะดึงพิกัดมาด้วย (แสดงแผนที่ในหน้าได้); ลิงก์สั้น (maps.app.goo.gl) เก็บไว้เปิดอย่างเดียว
 */
export function parseMap(raw: string): Parsed<MapInput> {
  const s = raw.trim();
  if (s === "") return { ok: true, data: { mapUrl: null, latitude: null, longitude: null } };
  const m = COORDS.exec(s);
  if (m) {
    const c = coords(m[1], m[2]);
    return c ? { ok: true, data: { mapUrl: null, ...c } } : { ok: false, errors: { map: "พิกัดไม่ถูกต้อง — ละติจูด −90 ถึง 90, ลองจิจูด −180 ถึง 180" } };
  }
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return { ok: false, errors: { map: "ใส่พิกัด เช่น 14.9930, 103.1029 หรือวางลิงก์ Google Maps" } };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, errors: { map: "ลิงก์ต้องขึ้นต้นด้วย https://" } };
  if (!MAP_HOSTS.test(url.hostname)) return { ok: false, errors: { map: "รองรับเฉพาะลิงก์ Google Maps" } };
  if (s.length > 2000) return { ok: false, errors: { map: "ลิงก์ยาวเกินไป" } };
  for (const re of URL_COORDS) {
    const hit = re.exec(s);
    const c = hit && coords(hit[1], hit[2]);
    if (c) return { ok: true, data: { mapUrl: url.toString(), ...c } };
  }
  return { ok: true, data: { mapUrl: url.toString(), latitude: null, longitude: null } };
}

/** ลิงก์เปิด Google Maps — ใช้ลิงก์ที่ผู้ใช้วาง ไม่มีก็สร้างจากพิกัด */
export function mapLink(s: { mapUrl: string | null; latitude: string | null; longitude: string | null }): string | null {
  if (s.mapUrl) return s.mapUrl;
  if (s.latitude && s.longitude) return `https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`;
  return null;
}

/** ค่าที่แสดงในช่องฟอร์ม Google Map จากข้อมูลที่บันทึกไว้ */
export const mapFieldValue = (s: MapInput): string => s.mapUrl ?? (s.latitude && s.longitude ? `${s.latitude}, ${s.longitude}` : "");

// ───────────── สถานที่ ─────────────

export type SiteInput = MapInput & {
  name: string;
  /** action ตรวจว่ามีอยู่จริง; ว่าง = หาเขตจากจังหวัด/อำเภอ */
  regionId: string | null;
  province: string | null;
  district: string | null;
};

export function parseSite(src: Source): Parsed<SiteInput> {
  const errors: FieldErrors = {};
  const name = text(src, "name");
  if (!name) errors.name = "ระบุชื่อสถานที่";
  else if (name.length > 200) errors.name = "ชื่อสถานที่ยาวเกิน 200 ตัวอักษร";
  else if (isPlaceholderSite(name)) errors.name = "ชื่อสถานที่ต้องไม่อยู่ในวงเล็บ";
  const province = orNull(text(src, "province"));
  const district = orNull(text(src, "district"));
  if (district && district.length > 100) errors.district = "ชื่ออำเภอยาวเกิน 100 ตัวอักษร";
  const map = parseMap(text(src, "map"));
  if (!map.ok) Object.assign(errors, map.errors);
  if (Object.keys(errors).length || !map.ok) return { ok: false, errors };
  return { ok: true, data: { name, regionId: orNull(text(src, "regionId")), province, district, ...map.data } };
}

// ───────────── การบำรุงรักษา ─────────────

export const MAX_NOTE = 4000;

export function parseMaintenance(src: Source): Parsed<{ maintenanceNote: string | null }> {
  const note = textBlock(src, "maintenanceNote");
  if (note.length > MAX_NOTE) return { ok: false, errors: { maintenanceNote: `ยาวเกิน ${MAX_NOTE.toLocaleString("en-US")} ตัวอักษร` } };
  return { ok: true, data: { maintenanceNote: orNull(note) } };
}

// ───────────── ทรัพย์สิน ─────────────

export const OWNER_TYPES: readonly AssetOwnerType[] = ["PEA", "CUSTOMER", "OTHER"];

export type AssetInput = {
  name: string;
  detail: string | null;
  ownerType: AssetOwnerType;
  /** ownerType = CUSTOMER — action ตรวจว่าเป็นคู่สัญญาของสถานที่นี้ */
  ownerCustomerId: string | null;
  /** ownerType = OTHER */
  ownerName: string | null;
  /** วันที่ติดตั้งอุปกรณ์ "YYYY-MM-DD" (ค.ศ.) */
  installedAt: string;
};

export function parseAsset(src: Source): Parsed<AssetInput> {
  const errors: FieldErrors = {};
  const name = text(src, "name");
  if (!name) errors.name = "ระบุชื่อทรัพย์สิน";
  else if (name.length > 200) errors.name = "ชื่อทรัพย์สินยาวเกิน 200 ตัวอักษร";
  const detail = textBlock(src, "detail");
  if (detail.length > 1000) errors.detail = "รายละเอียดยาวเกิน 1,000 ตัวอักษร";

  const rawDate = text(src, "installedAt");
  const installedAt = rawDate ? parseDmyBE(rawDate) : null;
  if (!rawDate) errors.installedAt = "ระบุวันที่ติดตั้งอุปกรณ์";
  else if (!installedAt) errors.installedAt = "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)";

  const owner = text(src, "ownerType") as AssetOwnerType;
  let ownerCustomerId: string | null = null;
  let ownerName: string | null = null;
  if (!OWNER_TYPES.includes(owner)) errors.ownerType = "เลือกเจ้าของทรัพย์สิน";
  else if (owner === "CUSTOMER") {
    ownerCustomerId = orNull(text(src, "ownerCustomerId"));
    if (!ownerCustomerId) errors.ownerCustomerId = "เลือกคู่สัญญาที่เป็นเจ้าของ";
  } else if (owner === "PEA") {
    // กฟภ. ต้องระบุหน่วยงานที่เป็นเจ้าของ (เช่น กฟฉ.3 นครราชสีมา, ฝ่ายเทคนิค)
    ownerName = orNull(text(src, "ownerName"));
    if (!ownerName) errors.ownerName = "ระบุหน่วยงานของ กฟภ.";
    else if (ownerName.length > 200) errors.ownerName = "ชื่อหน่วยงานยาวเกิน 200 ตัวอักษร";
  } else if (owner === "OTHER") {
    ownerName = orNull(text(src, "ownerName"));
    if (!ownerName) errors.ownerName = "ระบุชื่อเจ้าของทรัพย์สิน";
    else if (ownerName.length > 200) errors.ownerName = "ชื่อเจ้าของยาวเกิน 200 ตัวอักษร";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { name, detail: orNull(detail), ownerType: owner, ownerCustomerId, ownerName, installedAt: installedAt! } };
}

export function parseDocTitle(src: Source): Parsed<{ title: string | null }> {
  const title = orNull(text(src, "title"));
  if (title && title.length > 200) return { ok: false, errors: { title: "คำอธิบายยาวเกิน 200 ตัวอักษร" } };
  return { ok: true, data: { title } };
}

export type SiteKeys = { id: string; name: string; keys: string[] };

/**
 * คู่สถานที่ที่อาจเป็นที่เดียวกัน (ชื่อหลัก/ชื่ออื่นเข้าเงื่อนไข maybeSameSite) ยกเว้นคู่ที่ยืนยันแล้วว่าไม่ใช่
 * คืน id → สถานที่ที่อาจซ้ำ (เรียงตามชื่อ)
 */
export function similarSites(sites: SiteKeys[], distinct: Set<string>): Map<string, { id: string; name: string }[]> {
  const out = new Map<string, { id: string; name: string }[]>();
  for (let i = 0; i < sites.length; i++) {
    for (let j = i + 1; j < sites.length; j++) {
      const a = sites[i];
      const b = sites[j];
      if (distinct.has(pairKey(a.id, b.id))) continue;
      if (!a.keys.some((ka) => b.keys.some((kb) => maybeSameSite(ka, kb)))) continue;
      out.set(a.id, [...(out.get(a.id) ?? []), { id: b.id, name: b.name }]);
      out.set(b.id, [...(out.get(b.id) ?? []), { id: a.id, name: a.name }]);
    }
  }
  for (const list of out.values()) list.sort((x, y) => x.name.localeCompare(y.name, "th", { numeric: true }));
  return out;
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
