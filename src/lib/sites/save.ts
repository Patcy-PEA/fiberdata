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
async function linkUnlinkedLines(tx: TX, siteId: string, nameKeys: string[]) {
  const lines = await tx.serviceLineItem.findMany({ where: { serviceType: "SITE", siteId: null }, select: { id: true, origin: true } });
  for (const l of lines) if (nameKeys.includes(siteKey(l.origin))) await tx.serviceLineItem.update({ where: { id: l.id }, data: { siteId } });
}

/** สถานที่ที่ใช้ชื่อนี้ (ชื่อหลักหรือชื่ออื่นจากการรวม) — เทียบแบบไม่สนเว้นวรรค/คำย่อ */
export async function findSiteIdByKey(tx: Pick<TX, "site" | "siteAlias">, nameKey: string): Promise<string | null> {
  const main = await tx.site.findUnique({ where: { nameKey }, select: { id: true } });
  if (main) return main.id;
  const alias = await tx.siteAlias.findUnique({ where: { nameKey }, select: { siteId: true } });
  return alias?.siteId ?? null;
}

const duplicateName = (name: string): FieldErrors => ({ name: `มีสถานที่ชื่อนี้ (หรือชื่อที่ต่างกันแค่เว้นวรรค/คำย่อ) ในระบบแล้ว — ${name}` });

async function duplicateOf(tx: TX, key: string, exceptId?: string): Promise<FieldErrors | null> {
  const id = await findSiteIdByKey(tx, key);
  if (!id || id === exceptId) return null;
  const other = await tx.site.findUniqueOrThrow({ where: { id }, select: { name: true } });
  return duplicateName(other.name);
}

export async function createSiteTx(tx: TX, d: SiteInput): Promise<Saved<{ id: string }>> {
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  const key = siteKey(d.name);
  const dup = await duplicateOf(tx, key);
  if (dup) return { errors: dup };
  const s = await tx.site.create({ data: siteData(d, loc.regionId), select: { id: true } });
  await linkUnlinkedLines(tx, s.id, [key]);
  return { ok: true, id: s.id };
}

/**
 * แก้ข้อมูลสถานที่ — เปลี่ยนชื่อได้ (ชื่อเดิมเก็บเป็นชื่ออื่น ให้สัญญาใหม่ที่พิมพ์ชื่อเดิมยังผูกถูกที่)
 * รายการบริการที่ผูกไว้แล้วยังผูกอยู่เหมือนเดิม (ไม่แก้ข้อมูลสัญญา)
 */
export async function updateSiteTx(tx: TX, id: string, d: SiteInput): Promise<Saved> {
  const cur = await tx.site.findUnique({ where: { id }, select: { name: true, nameKey: true } });
  if (!cur) return MISSING;
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  const key = siteKey(d.name);
  const dup = await duplicateOf(tx, key, id);
  if (dup) return { errors: dup };
  if (key !== cur.nameKey) {
    const own = await tx.siteAlias.findUnique({ where: { nameKey: key }, select: { id: true } });
    if (own) await tx.siteAlias.delete({ where: { id: own.id } });
  }
  await tx.site.update({ where: { id }, data: siteData(d, loc.regionId) });
  if (key !== cur.nameKey) await tx.siteAlias.create({ data: { siteId: id, name: cur.name, nameKey: cur.nameKey } });
  await linkUnlinkedLines(tx, id, [key]);
  return { ok: true };
}

// ───────────── รวมสถานที่ที่ซ้ำ ─────────────

const pairOf = (a: string, b: string) => (a < b ? { siteAId: a, siteBId: b } : { siteAId: b, siteBId: a });

/** ช่องที่สถานที่หลักยังว่าง เติมจากสถานที่ที่ถูกรวม; รายละเอียดการบำรุงรักษาต่อท้ายกัน */
function fillFrom(keep: SiteRow, from: SiteRow) {
  const pick = (k: "regionId" | "province" | "district" | "mapUrl" | "maintenanceNote") => (keep[k] == null && from[k] != null ? { [k]: from[k] } : {});
  const hasPoint = keep.latitude != null && keep.longitude != null;
  const note =
    from.maintenanceNote && keep.maintenanceNote && from.maintenanceNote !== keep.maintenanceNote
      ? { maintenanceNote: `${keep.maintenanceNote}\n\n(จาก ${from.name})\n${from.maintenanceNote}` }
      : pick("maintenanceNote");
  return {
    ...pick("regionId"),
    ...pick("province"),
    ...pick("district"),
    ...pick("mapUrl"),
    ...(hasPoint || from.latitude == null || from.longitude == null ? {} : { latitude: from.latitude.toString(), longitude: from.longitude.toString() }),
    ...note,
  };
}

type SiteRow = {
  id: string;
  name: string;
  nameKey: string;
  regionId: string | null;
  province: string | null;
  district: string | null;
  mapUrl: string | null;
  latitude: { toString(): string } | null;
  longitude: { toString(): string } | null;
  maintenanceNote: string | null;
};

/**
 * รวมสถานที่ fromId เข้ากับ keepId: ย้ายรายการบริการ ทรัพย์สิน ไฟล์ ชื่ออื่น มาไว้ที่ keepId
 * ชื่อของ fromId กลายเป็นชื่ออื่นของ keepId แล้วลบ fromId — บันทึก audit ทุกแถวที่ย้าย
 */
export async function mergeSitesTx(tx: TX, keepId: string, fromId: string): Promise<Saved> {
  if (keepId === fromId) return { message: "เลือกสถานที่อื่นที่จะรวม" };
  const [keep, from] = await Promise.all([tx.site.findUnique({ where: { id: keepId } }), tx.site.findUnique({ where: { id: fromId } })]);
  if (!keep || !from) return { message: "ไม่พบสถานที่ที่จะรวม อาจถูกรวมหรือลบไปแล้ว" };

  for (const l of await tx.serviceLineItem.findMany({ where: { siteId: fromId }, select: { id: true } })) await tx.serviceLineItem.update({ where: { id: l.id }, data: { siteId: keepId } });
  for (const a of await tx.siteAsset.findMany({ where: { siteId: fromId }, select: { id: true } })) await tx.siteAsset.update({ where: { id: a.id }, data: { siteId: keepId } });
  for (const d of await tx.document.findMany({ where: { siteId: fromId }, select: { id: true } })) await tx.document.update({ where: { id: d.id }, data: { siteId: keepId } });
  for (const a of await tx.siteAlias.findMany({ where: { siteId: fromId }, select: { id: true } })) await tx.siteAlias.update({ where: { id: a.id }, data: { siteId: keepId } });
  for (const p of await tx.siteDistinctPair.findMany({ where: { OR: [{ siteAId: fromId }, { siteBId: fromId }] }, select: { id: true } })) await tx.siteDistinctPair.delete({ where: { id: p.id } });

  const fill = fillFrom(keep, from);
  await tx.site.delete({ where: { id: fromId } });
  if (Object.keys(fill).length) await tx.site.update({ where: { id: keepId }, data: fill });
  if (from.nameKey !== keep.nameKey) await tx.siteAlias.create({ data: { siteId: keepId, name: from.name, nameKey: from.nameKey } });
  return { ok: true };
}

/**
 * ลบสถานที่ที่กรอกผิด/ไม่มีใครใช้ → ลบจริง · มีสัญญา/ไฟล์/ทรัพย์สิน/อุปกรณ์/เส้นทางอ้างถึง → ซ่อน (deletedAt) ให้สัญญาเดิมเปิดดูเป็นประวัติได้
 * สัญญาที่ใช้งานอยู่ (ฉบับล่าสุด) ยังใช้สถานที่นี้ → ลบ/ซ่อนไม่ได้
 */
export async function deleteSiteTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>> {
  const s = await tx.site.findFirst({
    where: { id, deletedAt: null },
    select: {
      _count: { select: { lineItems: true, assets: true, documents: true, bandwidthDevices: true, bandwidthRoutesFrom: true, bandwidthRoutesTo: true } },
      lineItems: {
        select: { phase: { select: { revision: { select: { id: true, contract: { select: { contractNo: true, status: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { id: true } } } } } } } } },
      },
    },
  });
  if (!s) return MISSING;
  const revs = s.lineItems.map((l) => l.phase.revision);
  const active = [...new Set(revs.filter((x) => x.contract.status === "ACTIVE" && x.contract.revisions[0]?.id === x.id).map((x) => x.contract.contractNo))];
  if (active.length) return { message: `ลบไม่ได้ — สัญญาที่ใช้งานอยู่ยังใช้สถานที่นี้ (${active.join(", ")}) แก้ไขสัญญาให้ไม่ใช้สถานที่นี้ก่อน` };

  if (Object.values(s._count).some((n) => n > 0)) {
    await tx.site.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true, hidden: true };
  }
  for (const a of await tx.siteAlias.findMany({ where: { siteId: id }, select: { id: true } })) await tx.siteAlias.delete({ where: { id: a.id } });
  for (const p of await tx.siteDistinctPair.findMany({ where: { OR: [{ siteAId: id }, { siteBId: id }] }, select: { id: true } })) await tx.siteDistinctPair.delete({ where: { id: p.id } });
  await tx.site.delete({ where: { id } });
  return { ok: true, hidden: false };
}

/** ผู้ใช้ยืนยันว่า 2 สถานที่ "ไม่ใช่ที่เดียวกัน" — ไม่แนะนำให้รวมอีก */
export async function markDistinctTx(tx: TX, a: string, b: string, actor: string): Promise<Saved> {
  if (a === b) return { message: "เลือกสถานที่อื่น" };
  if ((await tx.site.count({ where: { id: { in: [a, b] } } })) !== 2) return MISSING;
  const pair = pairOf(a, b);
  if (!(await tx.siteDistinctPair.findUnique({ where: { siteAId_siteBId: pair }, select: { id: true } }))) await tx.siteDistinctPair.create({ data: { ...pair, createdBy: actor } });
  return { ok: true };
}

/**
 * จัดระเบียบชื่อสถานที่ตามกฎ siteKey ปัจจุบัน: สถานที่ที่คีย์ใหม่ตรงกัน (ต่างแค่เว้นวรรค/คำย่อ) รวมเป็นที่เดียว
 * ที่เก็บไว้ = มีรายการบริการมากสุด (เท่ากัน = สร้างก่อน) แล้วอัปเดต nameKey ทุกแถวเป็นคีย์ใหม่ — รันซ้ำได้
 */
export async function dedupeSitesTx(tx: TX): Promise<{ merged: { keep: string; from: string }[]; rekeyed: number }> {
  const sites = await tx.site.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, nameKey: true, _count: { select: { lineItems: true } } } });
  const groups = new Map<string, typeof sites>();
  for (const s of sites) groups.set(siteKey(s.name), [...(groups.get(siteKey(s.name)) ?? []), s]);
  const merged: { keep: string; from: string }[] = [];
  let rekeyed = 0;
  for (const [key, group] of groups) {
    const [keep, ...rest] = [...group].sort((a, b) => b._count.lineItems - a._count.lineItems);
    // ชื่อที่ถูกรวมใช้คีย์เดียวกับที่เก็บไว้ จึงไม่ต้องเก็บเป็นชื่ออื่น — ย้ายแถวเฉย ๆ
    for (const r of rest) {
      const res = await mergeSitesTx(tx, keep.id, r.id);
      if (!("ok" in res)) throw new Error(`รวม ${r.name} ไม่สำเร็จ`);
      merged.push({ keep: keep.name, from: r.name });
    }
    if (keep.nameKey !== key) {
      const clash = await tx.siteAlias.findUnique({ where: { nameKey: key }, select: { id: true } });
      if (clash) await tx.siteAlias.delete({ where: { id: clash.id } });
      await tx.site.update({ where: { id: keep.id }, data: { nameKey: key } });
      rekeyed++;
    }
  }
  // ชื่ออื่นที่คีย์เปลี่ยน / ซ้ำกับชื่อหลักแล้ว
  for (const a of await tx.siteAlias.findMany({ select: { id: true, name: true, nameKey: true, siteId: true } })) {
    const key = siteKey(a.name);
    const owner = await findSiteIdByKey(tx, key);
    if (owner && (owner !== a.siteId || key !== a.nameKey)) await tx.siteAlias.delete({ where: { id: a.id } });
    else if (key !== a.nameKey) await tx.siteAlias.update({ where: { id: a.id }, data: { nameKey: key } });
  }
  return { merged, rekeyed };
}

export async function updateMaintenanceTx(tx: TX, id: string, note: string | null, actor: string, now = new Date()): Promise<Saved> {
  if (!(await exists(tx, id))) return MISSING;
  await tx.site.update({ where: { id }, data: { maintenanceNote: note, maintenanceUpdatedAt: now, maintenanceUpdatedBy: actor } });
  return { ok: true };
}

/**
 * สถานที่ของรายการบริการ SITE ในสัญญา — หาจากชื่อหลัก/ชื่ออื่น (ไม่สนเว้นวรรค/คำย่อ) ไม่มีก็สร้างใหม่ใช้เขตของสัญญา
 * ชื่อในวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" ไม่ผูก
 */
export async function siteForLineTx(tx: TX, origin: string, regionId: string | null): Promise<string | null> {
  if (isPlaceholderSite(origin)) return null;
  const nameKey = siteKey(origin);
  const hit = await findSiteIdByKey(tx, nameKey);
  if (hit) return hit;
  const name = origin.trim().replace(/\s+/g, " ");
  const created = await tx.site.create({ data: { name, nameKey, regionId }, select: { id: true } });
  return created.id;
}

// ───────────── ทรัพย์สิน ─────────────

/** บริษัทที่มีรายการบริการในสถานที่นี้ (ทุกฉบับแก้ไข) — ตัวเลือกเจ้าของทรัพย์สิน */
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
  return ids.includes(d.ownerCustomerId) ? null : { ownerCustomerId: "เลือกได้เฉพาะบริษัทที่ใช้สถานที่นี้" };
}

const assetData = (d: AssetInput) => ({ name: d.name, detail: d.detail, ownerType: d.ownerType, ownerCustomerId: d.ownerCustomerId, ownerName: d.ownerName, installedAt: new Date(d.installedAt) });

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
