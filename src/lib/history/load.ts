import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTimeBE, formatRelativeTh } from "@/lib/format";
import { describeAudit, type CoreBatch, type PageKey, type Rec } from "@/lib/dashboard/audit-text";
import { ROLE_UNIT } from "@/lib/dashboard/format";
import { loadOwners } from "./owner";
import { SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import { fmtBahtTh } from "@/lib/dashboard/format";
import { diffServices, type DiffLine } from "@/lib/quotations/diff";
import { RESERVATION_KIND_LABEL } from "@/lib/reservations/labels";
import type { HistoryItem, IconKey, Tone } from "@/lib/dashboard/types";

/** ไอคอน + สีประจำหน้า สำหรับรายการประวัติ (สีมาจาก token ของระบบ) */
export const PAGE_STYLE: Record<PageKey, { icon: IconKey; tone: Tone }> = {
  customers: { icon: "users", tone: "opgw" },
  contracts: { icon: "doc", tone: "navy" },
  quotations: { icon: "doc", tone: "purple" },
  fiber: { icon: "core", tone: "wl" },
  sites: { icon: "org", tone: "site" },
  bandwidth: { icon: "wave", tone: "gold" },
  ducts: { icon: "duct", tone: "duct" },
  reservations: { icon: "cal", tone: "wl" },
  documents: { icon: "upload", tone: "muted" },
  rates: { icon: "coin", tone: "gold" },
  system: { icon: "edit", tone: "muted" },
};

export type HistoryEntry = {
  /** แถวประวัติ (ใช้กับ HistoryList / HistoryCard) */
  item: HistoryItem;
};

/**
 * ประวัติการแก้ไข (AuditLog) ที่ตรงเงื่อนไข ใหม่สุดก่อน → แปลงเป็นข้อความภาษาไทย (ใคร ทำอะไร กับอะไร ที่หน้าไหน เมื่อไหร่ ค่าเดิม→ใหม่)
 * ใช้ร่วมกันทุกหน้า — หน้าละเรื่องส่งเฉพาะ `where` ของตัวเอง เช่น core ของเส้นทางนี้:
 *   loadHistory({ OR: [{ entity: "CoreAssignment", entityId: { in: coreIds } }, { entity: "FiberSegment", entityId: segmentId }] }, 50)
 */
export async function loadHistory(where: Prisma.AuditLogWhereInput, take: number, now = new Date()): Promise<HistoryEntry[]> {
  const [audits, regions] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { at: "desc" }, take }),
    db.region.findMany({ select: { id: true, code: true, office: true, provinces: { select: { id: true, name: true } } } }),
  ]);
  const names = new Map<string, string>([
    ...regions.map((r) => [r.id, `${r.code} ${r.office}`] as [string, string]),
    ...regions.flatMap((r) => r.provinces.map((p) => [p.id, p.name] as [string, string])),
  ]);
  // ข้อมูลปัจจุบันของรายการที่บันทึกมีแค่ช่องเดียว (เช่น ลบเส้นทาง = deletedAt) → ใช้บอกชื่อเส้นทาง/core/บริษัท/สัญญา
  const idsOf = (entity: string) => [...new Set(audits.filter((a) => a.entity === entity).map((a) => a.entityId))];
  const [segRecs, coreRecs, custRecs, contractRecs, portRecs] = await Promise.all([
    db.fiberSegment.findMany({ where: { id: { in: idsOf("FiberSegment") } }, select: { id: true, nodeA: true, nodeB: true, totalCores: true } }),
    db.coreAssignment.findMany({
      where: { id: { in: idsOf("CoreAssignment") } },
      select: { id: true, coreNumber: true, segmentId: true, segment: { select: { nodeA: true, nodeB: true } } },
    }),
    db.customer.findMany({ where: { id: { in: idsOf("Customer") } }, select: { id: true, companyName: true } }),
    db.contract.findMany({ where: { id: { in: idsOf("Contract") } }, select: { id: true, contractNo: true } }),
    db.bandwidthPort.findMany({ where: { id: { in: idsOf("BandwidthPort") } }, select: { id: true, portNo: true, device: { select: { name: true } } } }),
  ]);
  // ใบเสนอ: ระยะ/รายการ → ใบเสนอ → ชื่อบริษัท (ใช้เรียกแถวประวัติว่าของบริษัทไหน)
  const snapOf = (a: (typeof audits)[number]) => (typeof a.newValue === "object" && a.newValue !== null ? a.newValue : a.oldValue) as Rec | null;
  const phaseIds = [
    ...idsOf("QuotationPhase"),
    ...audits.filter((a) => a.entity === "QuotationLine").map((a) => snapOf(a)?.phaseId),
  ].filter((x): x is string => typeof x === "string");
  const phaseRecs = phaseIds.length
    ? await db.quotationPhase.findMany({ where: { id: { in: [...new Set(phaseIds)] } }, select: { id: true, quotationId: true } })
    : [];
  // ระยะที่ถูกลบไปแล้วหาจากฐานข้อมูลไม่เจอ → ใช้ค่าในบันทึกประวัติของระยะนั้นแทน
  const phaseQuotation = new Map<string, string>([
    ...audits.filter((a) => a.entity === "QuotationPhase").flatMap((a) => (typeof snapOf(a)?.quotationId === "string" ? [[a.entityId, snapOf(a)!.quotationId as string] as [string, string]] : [])),
    ...phaseRecs.map((p) => [p.id, p.quotationId] as [string, string]),
  ]);
  const quotationOf = (a: (typeof audits)[number]): string | undefined => {
    if (a.entity === "Quotation") return a.entityId;
    if (a.entity === "QuotationPhase") return (snapOf(a)?.quotationId as string | undefined) ?? phaseQuotation.get(a.entityId);
    if (a.entity === "QuotationLine") return phaseQuotation.get(String(snapOf(a)?.phaseId));
    return undefined;
  };
  const quotationIds = [...new Set(audits.map(quotationOf).filter((x): x is string => !!x))];
  const quotationRecs = quotationIds.length
    ? await db.quotation.findMany({ where: { id: { in: quotationIds } }, select: { id: true, customer: { select: { companyName: true } }, baseContract: { select: { contractNo: true } } } })
    : [];
  const companyOf = new Map(quotationRecs.map((q) => [q.id, q.customer.companyName]));
  // ใบเสนอที่ถูกลบแล้วหาจากฐานข้อมูลไม่เจอ → ใช้ customerId ในบันทึกประวัติของใบเสนอนั้นแทน
  const missing = audits.filter((a) => a.entity === "Quotation" && !companyOf.has(a.entityId));
  const snapCustomerIds = missing.map((a) => snapOf(a)?.customerId).filter((x): x is string => typeof x === "string");
  if (snapCustomerIds.length) {
    const cs = new Map((await db.customer.findMany({ where: { id: { in: [...new Set(snapCustomerIds)] } }, select: { id: true, companyName: true } })).map((c) => [c.id, c.companyName]));
    for (const a of missing) {
      const name = cs.get(String(snapOf(a)?.customerId));
      if (name) companyOf.set(a.entityId, name);
    }
  }
  const baseContractOf = new Map(quotationRecs.map((q) => [q.id, q.baseContract?.contractNo]));
  const owners = await loadOwners(audits);
  const quotationRows = audits.flatMap((a) => {
    const q = quotationOf(a);
    const company = q ? companyOf.get(q) : undefined;
    return company ? [[a.entityId, { quotationCompany: company, quotationContract: baseContractOf.get(q!) ?? "" }] as [string, Rec]] : [];
  });
  // การจอง: ชื่อหน่วยงานที่จอง + เส้นทาง (core → ต้นทาง – ปลายทาง · port → อุปกรณ์)
  const resIds = idsOf("Reservation");
  const resRecs = resIds.length
    ? await db.reservation.findMany({
        where: { id: { in: resIds } },
        select: {
          id: true,
          orgName: true,
          cores: { select: { coreNumber: true, segment: { select: { nodeA: true, nodeB: true } } } },
          ports: { select: { portNo: true, device: { select: { name: true } } } },
        },
      })
    : [];
  const resRows = resRecs.map((r) => {
    const seg = r.cores[0]?.segment;
    const route = seg ? `${seg.nodeA} – ${seg.nodeB}` : r.ports[0]?.device.name;
    const nums = (xs: (number | null)[]) => xs.filter((n): n is number => n !== null).sort((x, y) => x - y);
    // จำนวน + เลข core/port ที่จองอยู่ (core ที่ยังไม่ระบุเลขนับในจำนวนแต่ไม่อยู่ในรายการเลข)
    const items = r.cores.length ? { unit: "core", total: r.cores.length, numbers: nums(r.cores.map((c) => c.coreNumber)) } : { unit: "port", total: r.ports.length, numbers: nums(r.ports.map((x) => x.portNo)) };
    return [r.id, { orgName: r.orgName, reservationRoute: route ?? "", reservedItems: items }] as [string, Rec];
  });
  const records = new Map<string, Rec>([
    ...resRows,
    ...quotationRows,
    ...segRecs.map((r) => [r.id, r] as [string, Rec]),
    ...coreRecs.map((r) => [r.id, { coreNumber: r.coreNumber, segmentId: r.segmentId, nodeA: r.segment.nodeA, nodeB: r.segment.nodeB }] as [string, Rec]),
    ...custRecs.map((r) => [r.id, r] as [string, Rec]),
    ...contractRecs.map((r) => [r.id, r] as [string, Rec]),
    ...portRecs.map((r) => [r.id, { portNo: r.portNo, deviceName: r.device.name }] as [string, Rec]),
  ]);

  // core หลายแกนที่กดบันทึกพร้อมกัน = แถวจาก transaction เดียวกัน (at เท่ากัน) ของเส้นทางเดียวกัน และการแก้แบบเดียวกัน → รวมเป็นรายการเดียว
  const asRec = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : null);
  // ทรัพย์สินที่เพิ่ม: ต้องบอกว่าอยู่สถานที่ไหน และเจ้าของเป็นใคร (ชื่อจากบันทึก หรือจากตารางถ้ายังมีอยู่)
  // ทรัพย์สินที่เพิ่ม/ลบ: ใช้ค่าใหม่ตอนเพิ่ม และค่าเดิมตอนลบ (ข้อมูลทั้งรายการ)
  const assetSnap = (a: (typeof audits)[number]) => asRec(a.oldValue === null ? a.newValue : a.oldValue);
  const assetAdds = audits.filter((a) => a.entity === "SiteAsset" && !a.field).map(assetSnap).filter((r): r is Rec => !!r);
  const siteNameOf = new Map((await db.site.findMany({ where: { id: { in: [...new Set(assetAdds.map((r) => String(r.siteId)))] } }, select: { id: true, name: true } })).map((s) => [s.id, s.name] as const));
  const custNameOf = new Map((await db.customer.findMany({ where: { id: { in: [...new Set(assetAdds.map((r) => String(r.ownerCustomerId)))] } }, select: { id: true, companyName: true } })).map((c) => [c.id, c.companyName] as const));
  const batches: (typeof audits)[] = [];
  const open = new Map<string, (typeof audits)[number][]>();
  for (const a of audits) {
    if (a.entity.startsWith("Quotation") && !a.field && quotationOf(a)) {
      // เพิ่ม/ลบใบเสนอ = ใบเสนอ + ระยะ + บรรทัดบริการ ที่เกิดพร้อมกัน → สรุปเป็นรายการเดียวต่อใบเสนอ
      const key = ["Q", a.actor, Math.floor(a.at.getTime() / 60000), String(quotationOf(a)) ].join("|");
      const hit = open.get(key);
      if (hit) hit.push(a);
      else {
        const batch = [a];
        batches.push(batch);
        open.set(key, batch);
      }
      continue;
    }
    if (a.entity !== "CoreAssignment") {
      batches.push([a]);
      continue;
    }
    const seg = asRec(a.newValue)?.segmentId ?? asRec(a.oldValue)?.segmentId ?? records.get(a.entityId)?.segmentId;
    const change = a.field ? `${a.field}:${JSON.stringify(a.oldValue)}>${JSON.stringify(a.newValue)}` : `create:${JSON.stringify(asRec(a.newValue)?.status ?? null)}`;
    // เทียบถึงวินาที: แถวของการบันทึกเดียวกันอาจมี at ต่างกันเป็นมิลลิวินาที
    const key = [a.actor, Math.floor(a.at.getTime() / 1000), String(seg), change].join("|");
    const hit = open.get(key);
    if (hit) hit.push(a);
    else {
      const batch = [a];
      batches.push(batch);
      open.set(key, batch);
    }
  }

  // การกดบันทึกครั้งเดียวที่แก้หลายช่องของรายการเดียวกัน (เช่น core 1 แกน: สถานะ+ผู้ใช้งาน+เหตุผล) → สรุปเป็นรายการเดียว ไม่แสดงค่าเดิม→ใหม่ทีละช่อง
  const fieldGroups = new Set<(typeof audits)[number][]>();
  const grouped: (typeof batches)[number][] = [];
  for (const b of batches) {
    const prev = grouped[grouped.length - 1];
    const a = b[0];
    const p = prev?.[0];
    if (prev && p && b.length === 1 && a.field && a.field !== "deletedAt" && prev.every((x) => x.field && x.field !== "deletedAt") && p.entity === a.entity && p.entityId === a.entityId && p.actor === a.actor && Math.floor(p.at.getTime() / 60000) === Math.floor(a.at.getTime() / 60000) && prev.length === (fieldGroups.has(prev) ? prev.length : 1)) {
      prev.push(a);
      fieldGroups.add(prev);
    } else grouped.push(b);
  }

  return grouped.map((batch): HistoryEntry => {
    const a = batch[0];
    const coreBatch: CoreBatch | undefined =
      batch.length > 1 && !(a.entity === "CoreAssignment")
        ? undefined
        : batch.length > 1
        ? {
            count: batch.length,
            cores: batch
              .map((x) => (asRec(x.newValue) ?? asRec(x.oldValue) ?? records.get(x.entityId))?.coreNumber)
              .filter((n): n is number => typeof n === "number")
              .sort((x, y) => x - y),
          }
        : undefined;
    const t = describeAudit(a, names, records, fieldGroups.has(batch) ? undefined : coreBatch);
    let diffs: HistoryItem["diffs"];
    let facts: HistoryItem["facts"];
    const reservedOf = (id: string) => {
      const it = records.get(id)?.reservedItems as { unit: string; total: number; numbers: number[] } | undefined;
      return it && it.total > 0
        ? [{ label: it.unit, value: `${it.numbers.length ? `${it.numbers.join(", ")} ` : ""}(${it.total} ${it.unit}${it.numbers.length < it.total ? " · บางส่วนยังไม่ระบุเลข" : ""})` }]
        : [];
    };
    // แก้ไขใบจอง (เช่น สถานะ) ก็บอก core/port ที่เกี่ยวข้อง + จำนวนด้วย
    if (a.entity === "Reservation" && a.field) facts = reservedOf(a.entityId);
    if (a.entity === "Reservation" && !a.field && t.action === "เพิ่ม") {
      // เพิ่มการจอง: บอกว่าใครจองอะไร เส้นทางไหน เพราะอะไร แทนชื่อรวม ๆ
      const r = asRec(a.newValue);
      const route = records.get(a.entityId)?.reservationRoute;
      const kind = r?.kind as keyof typeof RESERVATION_KIND_LABEL | undefined;
      t.what = `การจอง${kind ? ` ${RESERVATION_KIND_LABEL[kind]}` : ""}${typeof r?.orgName === "string" ? ` ของ ${r.orgName}` : ""}`;
      const val = (v: unknown, label: string) => (typeof v === "string" && v ? [{ label, value: v }] : []);
      const reserved = reservedOf(a.entityId);
      facts = [...val(route, "เส้นทาง"), ...reserved, ...val(r?.requesterName, "ผู้ขอ"), ...val(r?.reason, "เหตุผล")];
    }
    if (a.entity === "SiteAsset" && !a.field && (t.action === "เพิ่ม" || t.action === "ลบ")) {
      const r = assetSnap(a);
      const site = siteNameOf.get(String(r?.siteId));
      const owner = r?.ownerType === "CUSTOMER" ? custNameOf.get(String(r.ownerCustomerId)) : r?.ownerType === "PEA" ? `กฟภ. ${r.ownerName ?? ""}`.trim() : r?.ownerName;
      facts = [...(site ? [{ label: "สถานที่", value: site }] : []), ...(typeof owner === "string" && owner ? [{ label: "เจ้าของ", value: owner }] : [])];
    }
    if (fieldGroups.has(batch)) {
      // หลายช่องของรายการเดียว → หัวบอกว่า "ของอะไร" แล้วไล่ทีละช่อง เดิม → ใหม่ (ข้ามช่องที่ค่าไม่เปลี่ยน)
      const ds = batch.map((x) => describeAudit(x, names, records));
      t.what = ds[0].target ?? t.what;
      diffs = ds.flatMap((d) => (d.change && d.fieldLabel && d.change.before !== d.change.after ? [{ label: d.fieldLabel, ...d.change }] : []));
      t.change = undefined;
    }
    // แก้ช่องเดียว: ใช้หน้าตาเดียวกับแก้หลายช่อง — หัว = ของอะไร, ใต้หัว = "ช่อง: เดิม → ใหม่"
    if (!diffs && t.change && t.fieldLabel && t.target) {
      diffs = [{ label: t.fieldLabel, ...t.change }];
      t.what = t.target;
      t.change = undefined;
    }
    if (a.entity.startsWith("Quotation") && !a.field) {
      // ลบ+เพิ่มในครั้งเดียว = แก้ไขใบเสนอ (ระบบบันทึกซ้ำทั้งใบ) → นับตามฉบับใหม่
      const made = batch.filter((x) => x.oldValue === null);
      const dropped = batch.filter((x) => x.newValue === null);
      if (made.length && dropped.length) t.action = "แก้ไข";
      const counted = made.length ? made : batch;
      const n = (e: string) => counted.filter((x) => x.entity === e).length;
      // ใบเสนอไม่มีระยะ = มีระยะเดียวในระบบ → ไม่ต้องบอกว่า "1 ระยะ"
      const parts = [n("QuotationPhase") > 1 && `${n("QuotationPhase")} ระยะ`, n("QuotationLine") && `${n("QuotationLine")} รายการ`].filter(Boolean);
      t.what = `ใบเสนอค่าบริการ${parts.length ? ` (${parts.join(" · ")})` : ""}`;
      if (made.length && dropped.length) {
        // แก้ไขใบเสนอ: เทียบรายการเดิม (ที่ถูกลบ) กับรายการใหม่ → บอกว่าเพิ่ม/ลบ/เปลี่ยนอะไร ยอดเท่าไหร่
        const snap = (x: (typeof batch)[number], useOld: boolean) => (useOld ? x.oldValue : x.newValue) as Rec | null;
        const toLine = (r: Rec | null): DiffLine => ({ serviceType: String(r?.serviceType ?? ""), origin: String(r?.origin ?? ""), destination: String(r?.destination ?? ""), quantity: String(r?.quantity ?? "0"), amount: String(r?.manualAmount ?? r?.monthlyAmount ?? "0") });
        const lines = (xs: typeof batch, useOld: boolean) => xs.filter((x) => x.entity === "QuotationLine").map((x) => toLine(snap(x, useOld)));
        const total = (xs: typeof batch, useOld: boolean) => xs.filter((x) => x.entity === "QuotationPhase").reduce((sum, x) => sum + Number(snap(x, useOld)?.monthlyTotal ?? 0), 0).toFixed(2);
        const d = diffServices(lines(dropped, true), lines(made, false), { before: total(dropped, true), after: total(made, false) });
        const name = (l: DiffLine) => `${SERVICE_TYPE_LABEL[l.serviceType as keyof typeof SERVICE_TYPE_LABEL] ?? l.serviceType} ${l.origin}${l.destination ? ` – ${l.destination}` : ""}`;
        const qty = (l: DiffLine) => `${Number(l.quantity)} · ${fmtBahtTh(l.amount)}`;
        diffs = [
          ...d.added.map((l) => ({ label: `เพิ่ม ${name(l)}`, before: "—", after: qty(l) })),
          ...d.removed.map((l) => ({ label: `ลบ ${name(l)}`, before: qty(l), after: "—" })),
          ...d.changed.map((c) => ({ label: name(c.after), before: qty(c.before), after: qty(c.after) })),
          ...(d.beforeTotal !== d.afterTotal ? [{ label: "ค่าบริการรวมต่อเดือน", before: fmtBahtTh(d.beforeTotal), after: fmtBahtTh(d.afterTotal) }] : []),
        ];
      }
    }
    // ทุกแถวบอกว่าเป็นของบริษัท/สัญญาใด (ถ้ามี) — ข้ามที่ชื่อบอกอยู่แล้วในหัวแถว
    const isQuotation = a.entity.startsWith("Quotation");
    const ow = isQuotation ? { contractNo: records.get(a.entityId)?.quotationContract as string | undefined } : owners.get(`${a.entity}:${a.entityId}`);
    const company = isQuotation ? (records.get(a.entityId)?.quotationCompany as string | undefined) : a.entity === "Customer" ? undefined : (ow as { company?: string } | undefined)?.company;
    const contractNo = a.entity === "Contract" ? undefined : ow?.contractNo;
    const ctx = [...(company ? [{ label: "บริษัท", value: company }] : []), ...(contractNo ? [{ label: "สัญญา", value: contractNo }] : [])];
    if (ctx.length) facts = [...ctx, ...(facts ?? [])];
    const { tone } = PAGE_STYLE[t.pageKey];
    const unit = ROLE_UNIT[a.role] ?? a.role;
    const relative = formatRelativeTh(a.at, now);
    const when = `${formatDateTimeBE(a.at)} น.`;
    const id = String(a.id);
    return {
      item: { id, actor: a.actor, unit, action: t.action, what: t.what, page: t.page, tone, relative, when, diff: t.change, diffs, facts },
    };
  });
}
