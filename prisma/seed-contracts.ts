/**
 * นำเข้าสัญญาตัวอย่างจากไฟล์ data/contracts/*.json (ถอดจากเอกสารสัญญาจริงใน exampledata/)
 *
 * - ใช้ค่าตามเอกสารเท่านั้น ส่วนที่ไม่มีในเอกสารเป็น null
 * - ช่วงสาย (FiberSegment) สร้าง 1 เส้นต่อเส้นทาง (ต้นทาง|ปลายทาง|ระยะ) ใช้ร่วมทุก revision
 * - core: เฉพาะระยะที่มีผลปัจจุบัน — มีเลข core → IN_USE, ไม่มี → PENDING (รอ กบข./กดส. ระบุ)
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type {
  CableType,
  ContactRole,
  CustomerGroup,
  GuaranteeType,
  PrismaClient,
  QuantityUnit,
  RevisionType,
  ServiceType,
} from "../src/generated/prisma/client";

type Line = {
  serviceType: ServiceType;
  cableType: CableType | null;
  origin: string;
  destination: string | null;
  quantity: string | null;
  quantityUnit: QuantityUnit | null;
  circuitCount: number | null;
  coreNumbers: number[];
  distanceKm: string | null;
  rate: string | null;
  monthlyAmount: string;
  /** สัดส่วนที่รับผิดชอบเมื่อใช้ร่วม เช่น "0.500000" */
  shareRatio?: string | null;
  /** เอกสารพิมพ์ยอดไม่ตรงสูตร — เก็บยอดตามเอกสาร พร้อมคำอธิบาย */
  docDiscrepancy?: string | null;
  note: string | null;
};
type Phase = { phaseNo: number; effectiveStart: string | null; effectiveEnd: string | null; monthlyTotal: string; lines: Line[] };
type Revision = {
  revisionNo: number;
  revisionType: RevisionType;
  signedDate: string | null;
  documentRefs: string[];
  totalContractValue: string | null;
  guaranteeAmount: string | null;
  /** วันสุดท้ายที่เอกสารใช้คิดมูลค่าทั้งสัญญา (ถ้าไม่ตรงกับวันสิ้นสุดระยะ) */
  valuePeriodEnd?: string | null;
  /** มูลค่าในเอกสารต่างจากการคำนวณเล็กน้อย — คำอธิบาย */
  valueDiscrepancy?: string | null;
  sourceFile?: string;
  detailLevel?: "FULL" | "SUMMARY_ONLY";
  phases: Phase[];
  billingNotes?: string | null;
};
export type ContractFile = {
  contractNo: string;
  customer: {
    companyName: string;
    taxId: string | null;
    customerGroup: CustomerGroup | null;
    address: string | null;
    contacts: { name: string; role: ContactRole; phone: string | null; email: string | null; unit?: string | null }[];
  };
  signedDate: string | null;
  startDate: string | null;
  endDate: string | null;
  autoRenewYears: number | null;
  guaranteeType: GuaranteeType | null;
  paymentDays: number | null;
  regionHint: { province: string | null; district: string | null; regionCode: string | null; source?: string };
  revisions: Revision[];
  notes?: string[];
};

const d = (iso: string | null | undefined) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);
const ROUTE_TYPES = new Set<ServiceType>(["DARK_FIBER", "SUBMARINE", "OPGW", "WAVELENGTH"]);
const CABLE_FOR: Partial<Record<ServiceType, CableType>> = { SUBMARINE: "SUBMARINE", OPGW: "OPGW" };

export function loadContractFiles(root: string): ContractFile[] {
  const dir = join(root, "data", "contracts");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as ContractFile);
}

async function resolveRegionId(prisma: PrismaClient, regionId: Map<string, string>, hint: ContractFile["regionHint"]) {
  if (hint.regionCode && regionId.has(hint.regionCode)) return regionId.get(hint.regionCode)!;
  if (!hint.province) return null;
  const province = await prisma.province.findUnique({ where: { name: hint.province }, include: { districtOverrides: true } });
  if (!province) return null;
  const override = hint.district ? province.districtOverrides.find((o) => hint.district!.includes(o.district)) : undefined;
  return override?.regionId ?? province.defaultRegionId;
}

/** ระยะที่มีผล ณ วันนี้ของ revision ล่าสุดที่มีวันที่ (ไม่มี → ระยะสุดท้าย) */
function currentPhase(c: ContractFile, today: string): { rev: Revision; phase: Phase } | null {
  const revs = [...c.revisions].sort((a, b) => b.revisionNo - a.revisionNo);
  for (const rev of revs) {
    const dated = rev.phases.filter((p) => p.effectiveStart);
    if (!dated.length) continue;
    const hit = dated.find((p) => p.effectiveStart! <= today && (!p.effectiveEnd || today <= p.effectiveEnd));
    return { rev, phase: hit ?? dated[dated.length - 1] };
  }
  return null;
}

export async function seedContractFiles(prisma: PrismaClient, regionId: Map<string, string>, root: string, today: string) {
  const files = loadContractFiles(root);
  for (const c of files) {
    if (await prisma.contract.findUnique({ where: { contractNo: c.contractNo } })) {
      console.warn(`ข้าม ${c.contractNo}: มีอยู่แล้ว`);
      continue;
    }
    const region = await resolveRegionId(prisma, regionId, c.regionHint);
    const regionRow = region ? await prisma.region.findUnique({ where: { id: region } }) : null;

    const customer =
      (await prisma.customer.findFirst({ where: { companyName: c.customer.companyName } })) ??
      (await prisma.customer.create({
        data: {
          companyName: c.customer.companyName,
          taxId: c.customer.taxId,
          customerGroup: c.customer.customerGroup,
          address: c.customer.address,
          contacts: {
            create: c.customer.contacts.map((p) => ({ name: p.name, role: p.role, phone: p.phone, email: p.email })),
          },
        },
      }));

    // ช่วงสาย: 1 เส้นต่อเส้นทาง
    const segKey = (l: Line) => `${l.origin}|${l.destination}|${Number(l.distanceKm)}`;
    const segments = new Map<string, string>();
    for (const rev of c.revisions)
      for (const p of rev.phases)
        for (const l of p.lines) {
          if (!ROUTE_TYPES.has(l.serviceType) || !l.destination || !l.distanceKm || segments.has(segKey(l))) continue;
          const seg = await prisma.fiberSegment.create({
            data: {
              nodeA: l.origin,
              nodeB: l.destination,
              cableType: l.cableType ?? CABLE_FOR[l.serviceType] ?? null,
              totalCores: 24,
              distanceKm: l.distanceKm,
              regionId: region,
              province: c.regionHint.province,
              district: c.regionHint.district,
              note: `จาก ${c.contractNo} — จำนวน core ทั้งเส้นใช้ค่าปกติ 24 รอข้อมูลจริงจาก OFC${regionRow ? "" : " · ยังไม่ระบุเขต"}`,
              coreAssignments: { create: Array.from({ length: 24 }, (_, i) => ({ coreNumber: i + 1, status: "FREE" as const })) },
            },
          });
          segments.set(segKey(l), seg.id);
        }

    const latest = [...c.revisions].sort((a, b) => b.revisionNo - a.revisionNo)[0];
    const endDate = d(c.endDate);
    const contract = await prisma.contract.create({
      data: {
        contractNo: c.contractNo,
        customerId: customer.id,
        signedDate: d(c.signedDate),
        startDate: d(c.startDate),
        endDate,
        autoRenewYears: c.autoRenewYears ?? 3,
        guaranteeAmount: latest?.guaranteeAmount ?? null,
        guaranteeType: c.guaranteeType,
        status: c.endDate && c.endDate < today ? "EXPIRED" : "ACTIVE",
        paymentDays: c.paymentDays ?? 45,
        regions: region ? { connect: [{ id: region }] } : undefined,
        note: c.notes?.length ? c.notes.join(" · ").slice(0, 2000) : null,
        revisions: {
          create: c.revisions.map((rev) => ({
            revisionNo: rev.revisionNo,
            revisionType: rev.revisionType,
            signedDate: d(rev.signedDate),
            documentRefs: rev.documentRefs ?? [],
            totalContractValue: rev.totalContractValue,
            guaranteeAmount: rev.guaranteeAmount,
            note: [
              rev.detailLevel === "SUMMARY_ONLY" ? "ยอดสรุปตามบริการ (ไม่มีรายละเอียดรายเส้นทางในเอกสาร)" : null,
              rev.billingNotes,
              rev.valueDiscrepancy,
              rev.sourceFile ? `ที่มา: ${rev.sourceFile}` : null,
            ]
              .filter(Boolean)
              .join(" · ") || null,
            phases: {
              create: rev.phases.map((p) => ({
                phaseNo: p.phaseNo,
                effectiveStart: d(p.effectiveStart),
                effectiveEnd: d(p.effectiveEnd),
                monthlyTotal: p.monthlyTotal,
                lineItems: {
                  create: p.lines.map((l, i) => ({
                    lineNo: i + 1,
                    serviceType: l.serviceType,
                    cableType: l.cableType ?? CABLE_FOR[l.serviceType] ?? null,
                    origin: l.origin,
                    destination: l.destination,
                    quantity: l.quantity,
                    quantityUnit: l.quantityUnit,
                    circuitCount: l.circuitCount,
                    coreNumbers: l.coreNumbers ?? [],
                    distanceKm: l.distanceKm,
                    rate: l.rate,
                    monthlyAmount: l.monthlyAmount,
                    shareRatio: l.shareRatio ?? null,
                    note: [l.note, l.docDiscrepancy].filter(Boolean).join(" · ") || null,
                    fiberSegmentId: segments.get(segKey(l)) ?? null,
                  })),
                },
              })),
            },
          })),
        },
      },
      include: { revisions: { include: { phases: { include: { lineItems: true } } } } },
    });

    // core ของระยะที่มีผลปัจจุบัน
    const cur = currentPhase(c, today);
    if (cur) {
      const dbPhase = contract.revisions.find((r) => r.revisionNo === cur.rev.revisionNo)!.phases.find((p) => p.phaseNo === cur.phase.phaseNo)!;
      for (const li of dbPhase.lineItems) {
        if (!li.fiberSegmentId || li.quantityUnit !== "CORE" || !li.quantity) continue;
        if (li.coreNumbers.length) {
          await prisma.coreAssignment.updateMany({
            where: { segmentId: li.fiberSegmentId, coreNumber: { in: li.coreNumbers }, status: "FREE" },
            data: { status: "IN_USE", serviceLineItemId: li.id },
          });
        } else {
          await prisma.coreAssignment.createMany({
            data: Array.from({ length: Number(li.quantity) }, () => ({
              segmentId: li.fiberSegmentId!,
              serviceLineItemId: li.id,
              status: "PENDING" as const,
              coreNumber: null,
            })),
          });
        }
      }
    }
  }
  return files.length;
}
