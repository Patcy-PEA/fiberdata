import "server-only";
import type { ServiceType } from "@/generated/prisma/enums";
import { SERVICE_TYPES } from "@/lib/contracts/labels";
import { loadLocationOptions, type LocationOptions } from "@/lib/customers/load";
import { db } from "@/lib/db";
import type { SegmentLite } from "@/lib/contracts/routes";
import type { SegmentFile } from "@/lib/fiber/load";
import { loadRouteLites } from "@/lib/ducts/load";
import type { RouteLite } from "@/lib/ducts/compute";
import { getStorage } from "@/lib/files/storage";
import type { ConnectionForDoc, Sig } from "./document";
import { emptyConnection, NO_SIGNATURE, type ConnectionDraft, type ParsedConnectionLine } from "./validate";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export type ConnectionRow = {
  id: string;
  companyName: string;
  regionCode: string;
  provinceName: string;
  siteName: string;
  repName: string;
  status: "DRAFT" | "SENT" | "QUOTED";
  visitDate: string | null;
  preparedDate: string;
  sentAt: string | null;
  lineCount: number;
  /** ประเภทบริการที่มีในใบ เรียงตามลำดับของระบบ */
  services: ServiceType[];
  quotationId: string | null;
  /** ประเภทการเพิ่ม: มีไฟล์แนบ = "FILE" (บริษัทกรอกมา), ไม่มี = "FORM" (กรอกในระบบ) */
  source: "FORM" | "FILE";
};

export async function loadConnections(): Promise<ConnectionRow[]> {
  const rows = await db.connectionConfirmation.findMany({
    orderBy: [{ preparedDate: "desc" }, { createdAt: "desc" }],
    include: { region: { select: { code: true } }, lines: { select: { serviceType: true } }, _count: { select: { documents: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    companyName: r.companyName,
    regionCode: r.region.code,
    provinceName: r.provinceName,
    siteName: r.siteName,
    repName: r.repName,
    status: r.status,
    visitDate: r.visitDate ? iso(r.visitDate) : null,
    preparedDate: iso(r.preparedDate),
    sentAt: r.sentAt?.toISOString() ?? null,
    lineCount: r.lines.length,
    services: SERVICE_TYPES.map((s) => s.value).filter((v) => r.lines.some((l) => l.serviceType === v)),
    quotationId: r.quotationId,
    source: r._count.documents > 0 ? "FILE" : "FORM",
  }));
}

async function signature(key: string | null): Promise<{ data: Buffer; type: "png" | "jpg"; dataUrl: string } | null> {
  if (!key) return null;
  const f = await getStorage().get(key);
  if (!f) return null;
  const data = Buffer.from(f.data);
  const png = f.mimeType.includes("png");
  return { data, type: png ? "png" : "jpg", dataUrl: `data:${png ? "image/png" : "image/jpeg"};base64,${data.toString("base64")}` };
}

export type ConnectionView = {
  id: string;
  status: "DRAFT" | "SENT" | "QUOTED";
  sentAt: string | null;
  quotationId: string | null;
  draft: ConnectionDraft;
  /** ลายเซ็นที่บันทึกไว้ (data URL — /api/uploads เป็นของ กบท. เท่านั้น) */
  peaSignatureUrl: string | null;
  companySignatureUrl: string | null;
  /** ไฟล์แนบ (ฟอร์มที่บริษัทกรอกแล้ว ฯลฯ) */
  files: SegmentFile[];
};

const num = (s: { toString(): string } | null) => (s === null ? "" : String(Number(s.toString())));

export async function loadConnection(id: string): Promise<ConnectionView | null> {
  const r = await db.connectionConfirmation.findUnique({ where: { id }, include: { lines: { orderBy: { lineNo: "asc" } }, documents: { orderBy: { uploadedAt: "asc" }, select: { id: true, title: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } } } });
  if (!r) return null;
  const [pea, company] = await Promise.all([signature(r.peaSignatureKey), signature(r.companySignatureKey)]);
  const draft: ConnectionDraft = {
    ...emptyConnection(iso(r.preparedDate)),
    regionId: r.regionId,
    provinceName: r.provinceName,
    siteName: r.siteName,
    customerId: r.customerId ?? "",
    companyName: r.companyName,
    repName: r.repName,
    repPhone: r.repPhone,
    visitDate: iso(r.visitDate),
    preparedDate: iso(r.preparedDate),
    certified: r.certified,
    peaSignerName: r.peaSignerName,
    peaSignerPosition: r.peaSignerPosition,
    peaSignerDivision: r.peaSignerDivision,
    peaSignDate: iso(r.peaSignDate),
    peaSignature: NO_SIGNATURE,
    companySignerName: r.companySignerName,
    companySignerPosition: r.companySignerPosition,
    companySignerDivision: r.companySignerDivision,
    companySignDate: iso(r.companySignDate),
    companySignature: NO_SIGNATURE,
    lines: r.lines.map((l) => ({
      serviceType: l.serviceType,
      cableType: l.cableType ?? "",
      origin: l.origin,
      destination: l.destination ?? "",
      quantity: num(l.quantity),
      distanceKm: num(l.distanceKm),
      circuitCount: l.circuitCount === null ? "" : String(l.circuitCount),
      identifiers: l.identifiers,
      note: l.note ?? "",
    })),
  };
  return { id: r.id, status: r.status, sentAt: r.sentAt?.toISOString() ?? null, quotationId: r.quotationId, draft, peaSignatureUrl: pea?.dataUrl ?? null, companySignatureUrl: company?.dataUrl ?? null, files: r.documents };
}

export async function loadConnectionDoc(id: string): Promise<{ doc: ConnectionForDoc; fileName: string } | null> {
  const r = await db.connectionConfirmation.findUnique({ where: { id }, include: { region: { select: { code: true } }, lines: { orderBy: { lineNo: "asc" } } } });
  if (!r) return null;
  const [pea, company] = await Promise.all([signature(r.peaSignatureKey), signature(r.companySignatureKey)]);
  const sig = (s: Awaited<ReturnType<typeof signature>>): Sig => (s ? { data: s.data, type: s.type } : null);
  const lines: ParsedConnectionLine[] = r.lines.map((l) => ({
    lineNo: l.lineNo,
    serviceType: l.serviceType,
    cableType: l.cableType,
    origin: l.origin,
    destination: l.destination,
    quantity: num(l.quantity),
    quantityUnit: l.quantityUnit,
    distanceKm: l.distanceKm === null ? null : num(l.distanceKm),
    circuitCount: l.circuitCount,
    identifiers: l.identifiers,
    note: l.note,
  }));
  return {
    fileName: r.companyName,
    doc: {
      regionCode: r.region.code,
      provinceName: r.provinceName,
      siteName: r.siteName,
      companyName: r.companyName,
      repName: r.repName,
      repPhone: r.repPhone,
      visitDate: r.visitDate ? iso(r.visitDate) : null,
      preparedDate: iso(r.preparedDate),
      sentAt: r.sentAt?.toISOString() ?? null,
      certified: r.certified,
      lines,
      pea: { name: r.peaSignerName, position: r.peaSignerPosition, division: r.peaSignerDivision, date: r.peaSignDate ? iso(r.peaSignDate) : null, signature: sig(pea) },
      company: { name: r.companySignerName, position: r.companySignerPosition, division: r.companySignerDivision, date: r.companySignDate ? iso(r.companySignDate) : null, signature: sig(company) },
    },
  };
}

export type ConnectionOptions = {
  regions: { id: string; code: string }[];
  provinces: { name: string; regionId: string }[];
  customers: { id: string; companyName: string }[];
  locations: LocationOptions;
  /** จุดที่มีในทะเบียน (เส้นทาง Fiber, ท่อร้อยสาย, สถานที่ติดตั้งอุปกรณ์ Bandwidth) — ใช้เสนอชื่อต้นทาง/ปลายทาง */
  points: string[];
  /** เส้นทาง Fiber พร้อมเลข core ที่ว่างตอนนี้ — ใช้เติมระยะทางและให้กดเลือก core */
  segments: RegistrySegment[];
  ductRoutes: RouteLite[];
  /** อุปกรณ์ Bandwidth พร้อมเลข port ที่ว่าง (ไม่มีแถวใช้งาน/จอง/ชำรุด) */
  devices: RegistryDevice[];
  /** เส้นทางในทะเบียน Bandwidth — ใช้เสนอคู่ปลายทาง */
  bandwidthRoutes: { origin: string; destination: string | null }[];
};

export type RegistrySegment = SegmentLite & { totalCores: number; freeCores: number[] };
export type RegistryDevice = { id: string; name: string; siteNames: string[]; portCount: number; freePorts: number[] };

export async function loadConnectionOptions(): Promise<ConnectionOptions> {
  const [regions, provinces, customers, segmentRows, ductRoutes, deviceRows, bandwidthRoutes] = await Promise.all([
    db.region.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, code: true } }),
    db.province.findMany({ orderBy: { name: "asc" }, select: { name: true, defaultRegionId: true } }),
    db.customer.findMany({ orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
    db.fiberSegment.findMany({
      where: { deletedAt: null },
      orderBy: [{ nodeA: "asc" }, { nodeB: "asc" }],
      include: { coreAssignments: { where: { status: "FREE" }, select: { coreNumber: true } } },
    }),
    loadRouteLites(),
    db.bandwidthDevice.findMany({ orderBy: { name: "asc" }, include: { site: { select: { name: true, aliases: { select: { name: true } } } }, ports: { select: { portNo: true } } } }),
    db.bandwidthRoute.findMany({ where: { deletedAt: null }, select: { origin: true, destination: true } }),
  ]);
  const segments: RegistrySegment[] = segmentRows.map((s) => ({
    id: s.id,
    nodeA: s.nodeA,
    nodeB: s.nodeB,
    cableType: s.cableType,
    distanceKm: s.distanceKm.toString(),
    totalCores: s.totalCores,
    freeCores: s.coreAssignments.flatMap((c) => (c.coreNumber == null ? [] : [c.coreNumber])).sort((a, b) => a - b),
  }));
  const devices: RegistryDevice[] = deviceRows.map((d) => {
    const used = new Set(d.ports.map((p) => p.portNo));
    return { id: d.id, name: d.name, siteNames: [d.site.name, ...d.site.aliases.map((a) => a.name)], portCount: d.portCount, freePorts: Array.from({ length: d.portCount }, (_, i) => i + 1).filter((n) => !used.has(n)) };
  });
  const points = new Set<string>();
  for (const t of [...segments.flatMap((s) => [s.nodeA, s.nodeB]), ...ductRoutes.flatMap((r) => [r.origin, r.destination]), ...devices.flatMap((d) => d.siteNames), ...bandwidthRoutes.flatMap((r) => [r.origin, r.destination])]) if (t?.trim()) points.add(t.trim());
  return {
    regions,
    provinces: provinces.map((p) => ({ name: p.name, regionId: p.defaultRegionId })),
    customers,
    locations: await loadLocationOptions(),
    points: [...points].sort((a, b) => a.localeCompare(b, "th")),
    segments,
    ductRoutes,
    devices,
    bandwidthRoutes,
  };
}

/** ข้อมูลที่ใช้ทำใบเสนอจากใบยืนยัน — เฉพาะใบที่ส่งแล้วและยังไม่ได้ทำใบเสนอ */
export async function loadConnectionForQuote(id: string): Promise<{ customerId: string | null; companyName: string; lines: ParsedConnectionLine[] } | null> {
  const r = await db.connectionConfirmation.findUnique({ where: { id }, include: { lines: { orderBy: { lineNo: "asc" } } } });
  if (!r || r.status !== "SENT") return null;
  return {
    customerId: r.customerId,
    companyName: r.companyName,
    lines: r.lines.map((l) => ({
      lineNo: l.lineNo,
      serviceType: l.serviceType,
      cableType: l.cableType,
      origin: l.origin,
      destination: l.destination,
      quantity: num(l.quantity),
      quantityUnit: l.quantityUnit,
      distanceKm: l.distanceKm === null ? null : num(l.distanceKm),
      circuitCount: l.circuitCount,
      identifiers: l.identifiers,
      note: l.note,
    })),
  };
}
