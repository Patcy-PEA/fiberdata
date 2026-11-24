import type { TX } from "@/lib/db";
import type { PendingUpload } from "@/lib/documents/save";
import { resolveRegionId } from "@/lib/fiber/compute";
import { ductRouteKey, subductCapacity } from "./compute";
import { SUBDUCTS_PER_MAIN } from "./labels";
import type { FieldErrors, RouteInput } from "./validate";

/**
 * เขียนข้อมูลจุด/เส้นทางท่อร้อยสาย — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวเขียนทีละแถว (ไม่ใช้ createMany/nested create) เพื่อให้ audit log บันทึกครบพร้อม id ของแถว
 */

export type Saved<T = object> = ({ ok: true } & T) | { errors: FieldErrors } | { message: string };

const MISSING = { message: "ไม่พบจุดนี้ อาจถูกลบไปแล้ว" };

/** จุดที่ยังไม่ถูกลบ — จุดที่ลบ (ซ่อน) แล้วแก้ไขอะไรไม่ได้ */
const live = (tx: TX, id: string) => tx.conduitRoute.findFirst({ where: { id, deletedAt: null }, select: { id: true } });

/** เขตที่เลือกต้องมีจริง; ไม่เลือกเขต → หาจากจังหวัด/อำเภอ */
async function resolveLocation(tx: TX, d: RouteInput): Promise<{ regionId: string | null } | { errors: FieldErrors }> {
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

async function duplicateRoute(tx: TX, d: RouteInput, exceptId?: string): Promise<boolean> {
  const key = ductRouteKey(d.origin, d.destination);
  const all = await tx.conduitRoute.findMany({ where: { deletedAt: null }, select: { id: true, origin: true, destination: true } });
  return all.some((r) => r.id !== exceptId && ductRouteKey(r.origin, r.destination) === key);
}

const duplicateError = (d: RouteInput): FieldErrors => ({ [d.destination ? "destination" : "origin"]: d.destination ? "มีจุดต้นทาง–ปลายทางนี้ในระบบแล้ว" : "มีจุดชื่อนี้ในระบบแล้ว" });

/** สร้างท่อใหญ่ 1 ท่อพร้อมท่อย่อย 3 ท่อ */
export async function createMainDuct(tx: TX, routeId: string, ductNo: number) {
  const m = await tx.mainDuct.create({ data: { routeId, ductNo }, select: { id: true } });
  for (let n = 1; n <= SUBDUCTS_PER_MAIN; n++) await tx.subDuct.create({ data: { mainDuctId: m.id, subductNo: n } });
}

const routeData = (d: RouteInput, regionId: string | null) => ({
  origin: d.origin,
  destination: d.destination,
  distanceKm: d.distanceKm,
  regionId,
  province: d.province,
  district: d.district,
  note: d.note,
});

export async function createRouteTx(tx: TX, d: RouteInput): Promise<Saved<{ id: string }>> {
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  if (await duplicateRoute(tx, d)) return { errors: duplicateError(d) };
  const r = await tx.conduitRoute.create({ data: routeData(d, loc.regionId), select: { id: true } });
  for (let n = 1; n <= d.mainDucts; n++) await createMainDuct(tx, r.id, n);
  return { ok: true, id: r.id };
}

export async function updateRouteTx(tx: TX, id: string, d: RouteInput): Promise<Saved> {
  if (!(await live(tx, id))) return MISSING;
  const loc = await resolveLocation(tx, d);
  if ("errors" in loc) return loc;
  if (await duplicateRoute(tx, d, id)) return { errors: duplicateError(d) };

  // การเช่าไม่ผูกกับท่อย่อยเฉพาะตัว (subductId ว่างเสมอ) จึงนับต่อจุดและเทียบกับความจุใหม่
  const rented = await tx.ductBooking.count({ where: { routeId: id } });
  if (rented > subductCapacity(d.mainDucts)) return { errors: { mainDucts: `ลดไม่ได้ — มีการเช่าอยู่ ${rented} ท่อย่อย (จุดนี้เหลือได้ ${subductCapacity(d.mainDucts)})` } };
  const mains = await tx.mainDuct.findMany({ where: { routeId: id }, orderBy: { ductNo: "asc" }, select: { id: true, ductNo: true, subDucts: { select: { id: true } } } });
  const removing = mains.filter((m) => m.ductNo > d.mainDucts);

  await tx.conduitRoute.update({ where: { id }, data: routeData(d, loc.regionId) });
  for (const m of removing) {
    for (const s of m.subDucts) await tx.subDuct.delete({ where: { id: s.id } });
    await tx.mainDuct.delete({ where: { id: m.id } });
  }
  for (let n = mains.length + 1; n <= d.mainDucts; n++) await createMainDuct(tx, id, n);
  return { ok: true };
}

/**
 * ลบจุด — สัญญาที่ใช้งานอยู่ (ฉบับล่าสุด สถานะใช้งาน) ยังใช้จุดนี้ → ลบไม่ได้
 * ไม่มีอะไรอ้างถึงเลย → ลบแถวจริง; สัญญาเก่า/การจองยังอ้างถึง → ซ่อน (deletedAt) เก็บไว้เป็นประวัติ
 */
export async function deleteRouteTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>> {
  const r = await tx.conduitRoute.findFirst({
    where: { id, deletedAt: null },
    select: {
      _count: { select: { lineItems: true, bookings: true, costShares: true, documents: true } },
      lineItems: {
        select: { phase: { select: { revision: { select: { id: true, contract: { select: { contractNo: true, status: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { id: true } } } } } } } } },
      },
      mainDucts: { select: { id: true, subDucts: { select: { id: true } } } },
    },
  });
  if (!r) return MISSING;
  const revs = r.lineItems.map((l) => l.phase.revision);
  const active = [...new Set(revs.filter((x) => x.contract.status === "ACTIVE" && x.contract.revisions[0]?.id === x.id).map((x) => x.contract.contractNo))];
  if (active.length) return { message: `ลบไม่ได้ — สัญญาที่ใช้งานอยู่ยังใช้จุดนี้ (${active.join(", ")}) แก้ไขสัญญาให้ไม่ใช้จุดนี้ก่อน` };

  if (r._count.lineItems || r._count.bookings || r._count.costShares || r._count.documents) {
    await tx.conduitRoute.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true, hidden: true };
  }
  for (const m of r.mainDucts) {
    for (const s of m.subDucts) await tx.subDuct.delete({ where: { id: s.id } });
    await tx.mainDuct.delete({ where: { id: m.id } });
  }
  await tx.conduitRoute.delete({ where: { id } });
  return { ok: true, hidden: false };
}

const FILE_MISSING = { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" };

/** แนบไฟล์เอกสาร/รูปที่เกี่ยวข้องกับจุดท่อ */
export async function attachRouteFileTx(tx: TX, routeId: string, file: PendingUpload, title: string | null, uploadedBy: string): Promise<Saved<{ id: string }>> {
  if (!(await live(tx, routeId))) return MISSING;
  const doc = await tx.document.create({
    data: { kind: "OTHER", title, fileKey: file.key, fileName: file.fileName, mimeType: file.mimeType, sizeBytes: file.sizeBytes, uploadedBy, conduitRouteId: routeId },
    select: { id: true },
  });
  return { ok: true, id: doc.id };
}

/** ลบไฟล์แนบของจุดท่อ — คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteRouteFileTx(tx: TX, routeId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  if (!(await live(tx, routeId))) return MISSING;
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { conduitRouteId: true, fileKey: true } });
  if (!doc || doc.conduitRouteId !== routeId) return FILE_MISSING;
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}

/** แก้คำอธิบายของไฟล์แนบ (ไฟล์เองไม่เปลี่ยน) */
export async function updateRouteFileTx(tx: TX, routeId: string, documentId: string, title: string | null): Promise<Saved> {
  if (!(await live(tx, routeId))) return MISSING;
  const doc = await tx.document.findUnique({ where: { id: documentId }, select: { conduitRouteId: true } });
  if (!doc || doc.conduitRouteId !== routeId) return FILE_MISSING;
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}
