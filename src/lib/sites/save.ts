import type { TX } from "@/lib/db";
import type { PendingUpload } from "@/lib/documents/save";
import { resolveRegionId } from "@/lib/fiber/compute";
import { isPlaceholderSite, siteKey, type AssetInput, type FieldErrors, type SiteInput } from "./validate";

/**
 * เขียนข้อมูลสถานที่ / ทรัพย์สิน / ไฟล์ของสถานที่ — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวเขียนทีละแถว (ไม่ใช้ createMany/nested create) เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

export type Saved<T = object> = ({ ok: true } & T) | { errors: FieldErrors } | { message: string };

const MISSING = { message: "ไม่พบสถานที่นี้" };
const FILE_MISSING = { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" };
const ASSET_MISSING = { message: "ไม่พบทรัพย์สินรายการนี้ อาจถูกลบไปแล้ว" };
const DUPLICATE: FieldErrors = { name: "มีสถานที่ชื่อนี้ในระบบแล้ว" };

const exists = (tx: TX, id: string) => tx.site.findUnique({ where: { id }, select: { id: true } });

/** เขตที่เลือกต้องมีจริง; ไม่เลือกเขต → หาจากจังหวัด/อำเภอ */
async function resolveLocation(tx: TX, d: SiteInput): Promise<{ regionId: string | null } | { errors: FieldErrors }> {
  if (d.regionId) {
    const hit = await tx.region.findUnique({ where: { id: d.regionId }, select: { id: true } });
    return hit ? { regionId: hit.id } : { errors: { regionId: "เขตไม่ถูกต้อง" } };
  }
  if (!d.province) return { regionId: null };
  const rules = (await tx.province.findMany({ select: { name: true, defaultRegionId: true, districtOverrides: { select: { district: true, regionId: true } } } })).map((p) => ({
    name: p.name,
    defaultRegionId: p.defaultRegionId,
    overrides: p.districtOverrides,
  }));
  return { regionId: resolveRegionId(d.province, d.district, rules) };
}

const siteData = (d: SiteInput, regionId: string | null) => ({
  name: d.name,
  nameKey: siteKey(d.name),
  regionId,
  province: d.province,
  district: d.district,
  mapUrl: d.mapUrl,
  latitude: d.latitude,
  longitude: d.longitude,
});

/** รายการบริการ SITE ที่ยังไม่ผูกสถานที่และชื่อตรงกัน → ผูกกับสถานที่นี้ */
async function linkUnlinkedLines(tx: TX, siteId: string, nameKey: string) {
  const lines = await tx.serviceLineItem.findMany({ where: { serviceType: "SITE", siteId: null }, select: { id: true, origin: true } });
  for (const l of lines) if (siteKey(l.origin) === nameKey) await tx.serviceLineItem.update({ where: { id: l.id }, data: { siteId } });
}

export async function createSiteTx(tx: TX, d: SiteInput): Promise<Saved<{ id: string }>> {
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  const key = siteKey(d.name);
  if (await tx.site.findUnique({ where: { nameKey: key }, select: { id: true } })) return { errors: DUPLICATE };
  const s = await tx.site.create({ data: siteData(d, loc.regionId), select: { id: true } });
  await linkUnlinkedLines(tx, s.id, key);
  return { ok: true, id: s.id };
}

/** แก้ข้อมูลสถานที่ — เปลี่ยนชื่อได้ รายการบริการที่ผูกไว้แล้วยังผูกอยู่เหมือนเดิม (ไม่แก้ข้อมูลสัญญา) */
export async function updateSiteTx(tx: TX, id: string, d: SiteInput): Promise<Saved> {
  if (!(await exists(tx, id))) return MISSING;
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  const key = siteKey(d.name);
  const dup = await tx.site.findUnique({ where: { nameKey: key }, select: { id: true } });
  if (dup && dup.id !== id) return { errors: DUPLICATE };
  await tx.site.update({ where: { id }, data: siteData(d, loc.regionId) });
  await linkUnlinkedLines(tx, id, key);
  return { ok: true };
}

export async function updateMaintenanceTx(tx: TX, id: string, note: string | null, actor: string, now = new Date()): Promise<Saved> {
  if (!(await exists(tx, id))) return MISSING;
  await tx.site.update({ where: { id }, data: { maintenanceNote: note, maintenanceUpdatedAt: now, maintenanceUpdatedBy: actor } });
  return { ok: true };
}

/**
 * สถานที่ของรายการบริการ SITE ในสัญญา — หาจากชื่อ (ไม่สนช่องว่าง/ตัวพิมพ์) ไม่มีก็สร้างใหม่ใช้เขตของสัญญา
 * ชื่อในวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" ไม่ผูก
 */
export async function siteForLineTx(tx: TX, origin: string, regionId: string | null): Promise<string | null> {
  if (isPlaceholderSite(origin)) return null;
  const nameKey = siteKey(origin);
  const hit = await tx.site.findUnique({ where: { nameKey }, select: { id: true } });
  if (hit) return hit.id;
  const name = origin.trim().replace(/\s+/g, " ");
  const created = await tx.site.create({ data: { name, nameKey, regionId }, select: { id: true } });
  return created.id;
}

// ───────────── ทรัพย์สิน ─────────────

/** คู่สัญญาที่มีรายการบริการในสถานที่นี้ (ทุกฉบับแก้ไข) — ตัวเลือกเจ้าของทรัพย์สิน */
export const siteCustomerIds = async (tx: Pick<TX, "customer">, siteId: string): Promise<string[]> =>
  (
    await tx.customer.findMany({
      where: { contracts: { some: { revisions: { some: { phases: { some: { lineItems: { some: { siteId } } } } } } } } },
      select: { id: true },
    })
  ).map((c) => c.id);

async function checkOwner(tx: TX, siteId: string, d: AssetInput): Promise<FieldErrors | null> {
  if (d.ownerType !== "CUSTOMER" || !d.ownerCustomerId) return null;
  const ids = await siteCustomerIds(tx, siteId);
  return ids.includes(d.ownerCustomerId) ? null : { ownerCustomerId: "เลือกได้เฉพาะคู่สัญญาที่ใช้สถานที่นี้" };
}

const assetData = (d: AssetInput) => ({ name: d.name, detail: d.detail, ownerType: d.ownerType, ownerCustomerId: d.ownerCustomerId, ownerName: d.ownerName });

const docData = (siteId: string, assetId: string | null, f: PendingUpload, title: string | null, uploadedBy: string) => ({
  kind: "OTHER" as const,
  title,
  fileKey: f.key,
  fileName: f.fileName,
  mimeType: f.mimeType,
  sizeBytes: f.sizeBytes,
  uploadedBy,
  siteId,
  siteAssetId: assetId,
});

/** เพิ่มทรัพย์สิน 1 รายการ พร้อมไฟล์แนบ (ไม่บังคับ) */
export async function addAssetTx(tx: TX, siteId: string, d: AssetInput, files: PendingUpload[], actor: string): Promise<Saved<{ id: string }>> {
  if (!(await exists(tx, siteId))) return MISSING;
  const bad = await checkOwner(tx, siteId, d);
  if (bad) return { errors: bad };
  const a = await tx.siteAsset.create({ data: { ...assetData(d), siteId, createdBy: actor }, select: { id: true } });
  for (const f of files) await tx.document.create({ data: docData(siteId, a.id, f, null, actor) });
  return { ok: true, id: a.id };
}

const assetOf = (tx: TX, siteId: string, assetId: string) => tx.siteAsset.findFirst({ where: { id: assetId, siteId }, select: { id: true } });

export async function updateAssetTx(tx: TX, siteId: string, assetId: string, d: AssetInput): Promise<Saved> {
  if (!(await assetOf(tx, siteId, assetId))) return ASSET_MISSING;
  const bad = await checkOwner(tx, siteId, d);
  if (bad) return { errors: bad };
  await tx.siteAsset.update({ where: { id: assetId }, data: assetData(d) });
  return { ok: true };
}

/** ลบทรัพย์สินพร้อมไฟล์แนบ — คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteAssetTx(tx: TX, siteId: string, assetId: string): Promise<Saved<{ fileKeys: string[] }>> {
  if (!(await assetOf(tx, siteId, assetId))) return ASSET_MISSING;
  const docs = await tx.document.findMany({ where: { siteAssetId: assetId }, select: { id: true, fileKey: true } });
  for (const doc of docs) await tx.document.delete({ where: { id: doc.id } });
  await tx.siteAsset.delete({ where: { id: assetId } });
  return { ok: true, fileKeys: docs.map((d) => d.fileKey) };
}

// ───────────── ไฟล์ของสถานที่ ─────────────

/** แนบไฟล์ — assetId ว่าง = เอกสารการบำรุงรักษา */
export async function attachSiteFileTx(tx: TX, siteId: string, assetId: string | null, file: PendingUpload, title: string | null, uploadedBy: string): Promise<Saved<{ id: string }>> {
  if (!(await exists(tx, siteId))) return MISSING;
  if (assetId && !(await assetOf(tx, siteId, assetId))) return ASSET_MISSING;
  const doc = await tx.document.create({ data: docData(siteId, assetId, file, title, uploadedBy), select: { id: true } });
  return { ok: true, id: doc.id };
}

const fileOf = (tx: TX, siteId: string, documentId: string) => tx.document.findFirst({ where: { id: documentId, siteId }, select: { id: true, fileKey: true } });

export async function updateSiteFileTx(tx: TX, siteId: string, documentId: string, title: string | null): Promise<Saved> {
  if (!(await fileOf(tx, siteId, documentId))) return FILE_MISSING;
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}

export async function deleteSiteFileTx(tx: TX, siteId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  const doc = await fileOf(tx, siteId, documentId);
  if (!doc) return FILE_MISSING;
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}
