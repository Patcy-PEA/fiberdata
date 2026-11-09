/**
 * แปลงแถวข้อมูลเป็น JSON ที่เก็บใน AuditLog และหาฟิลด์ที่เปลี่ยน — pure functions
 */

/** ฟิลด์ระบบที่ไม่ต้องบันทึกการเปลี่ยนแปลง */
export const IGNORED_FIELDS = new Set(["createdAt", "updatedAt"]);

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** Decimal → string (ไม่เสียความแม่นยำ), Date → ISO, BigInt → string */
export function toJson(v: unknown): Json {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (Array.isArray(v)) return v.map(toJson);
  if (typeof v === "object") {
    // Prisma.Decimal (decimal.js) มี toFixed + d/e/s
    const o = v as Record<string, unknown>;
    if (typeof o.toFixed === "function" && "d" in o && "e" in o && "s" in o) return String(v);
    const out: Record<string, Json> = {};
    for (const [k, val] of Object.entries(o)) out[k] = toJson(val);
    return out;
  }
  return String(v);
}

/** เฉพาะคอลัมน์ข้อมูลของแถว (ตัด relation ที่ include มา และฟิลด์ระบบ) */
export function snapshot(row: Record<string, unknown> | null | undefined): Record<string, Json> | null {
  if (!row) return null;
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(row)) {
    if (IGNORED_FIELDS.has(k)) continue;
    const isRelation = v !== null && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v) && !("d" in (v as object));
    if (isRelation) continue;
    if (Array.isArray(v) && v.some((x) => x !== null && typeof x === "object" && !(x instanceof Date))) continue;
    out[k] = toJson(v);
  }
  return out;
}

export type FieldChange = { field: string; oldValue: Json; newValue: Json };

/** ฟิลด์ที่ค่าเปลี่ยนระหว่าง before → after */
export function diffRows(before: Record<string, Json> | null, after: Record<string, Json> | null): FieldChange[] {
  if (!before || !after) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: FieldChange[] = [];
  for (const k of keys) {
    if (IGNORED_FIELDS.has(k)) continue;
    const a = before[k] ?? null;
    const b = after[k] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ field: k, oldValue: a, newValue: b });
  }
  return out.sort((x, y) => x.field.localeCompare(y.field));
}
