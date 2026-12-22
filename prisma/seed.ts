/**
 * Seed ข้อมูลอ้างอิง + สัญญาตัวอย่าง 3 ฉบับจาก docs/REQUIREMENTS.md §6
 *
 * - ใช้เฉพาะตัวเลขที่ระบุในเอกสาร ไม่แต่งรายละเอียดเพิ่ม ส่วนที่เอกสารไม่ระบุเก็บเป็น null
 *   และบันทึกใน note ว่า "ยังไม่ได้นำเข้า" (CLAUDE.md: ห้ามแต่งข้อมูลลูกค้าจริงเพิ่ม)
 * - ค่าที่คำนวณย้อนจากยอดในเอกสาร (เช่น จำนวนตู้ = ยอด / 10,000) ระบุใน note ว่า "คำนวณจากยอด"
 * - รันซ้ำได้: ลบข้อมูลทุกตารางยกเว้น AuditLog (append-only) แล้วสร้างใหม่
 *
 * รัน: npx prisma db seed
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type CableType,
  type QuantityUnit,
  type ServiceType,
} from "../src/generated/prisma/client";
import { isPlaceholderSite, siteKey } from "../src/lib/sites/validate";
import { seedContractFiles } from "./seed-contracts";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const root = join(__dirname, "..");
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(join(root, rel), "utf8")) as T;

// ───────── types ของไฟล์ data/*.json ─────────
type RegionsFile = {
  regions: {
    code: string;
    office: string;
    area: string;
    provinces: (string | { province: string; districts_only?: string[]; districts_except?: string[] })[];
  }[];
};
type RatesFile = {
  rates: {
    service_type: ServiceType;
    cable?: string[];
    rate: number;
    unit: string;
    effective_from: string;
    min_rule?: { metric: string; threshold_lt: number; add: number; cap: number };
  }[];
};

const CABLE_MAP: Record<string, CableType> = { ADSS: "ADSS", "Fig-8": "FIG8", OPGW: "OPGW", Submarine: "SUBMARINE" };

async function clear() {
  // ลำดับลูก → แม่; AuditLog ไม่ลบ (append-only, trigger บล็อก)
  // Bandwidth: port → อุปกรณ์ (อ้างถึง Site/Customer/Contract จึงต้องลบก่อน)
  await prisma.bandwidthPort.deleteMany();
  await prisma.bandwidthDevice.deleteMany();
  await prisma.coreLossRecord.deleteMany();
  await prisma.coreAssignment.deleteMany();
  await prisma.routeCostShare.deleteMany();
  await prisma.siteEquipment.deleteMany();
  await prisma.document.deleteMany();
  await prisma.siteAsset.deleteMany();
  await prisma.ductBooking.deleteMany();
  await prisma.subDuct.deleteMany();
  await prisma.mainDuct.deleteMany();
  await prisma.conduitRoute.deleteMany();
  await prisma.serviceLineItem.deleteMany();
  await prisma.bandwidthRoute.deleteMany(); // ทะเบียนเส้นทาง Bandwidth — ล้างทิ้งทั้งชุด แล้วรัน db:backfill-bw-routes สร้างใหม่จากสัญญา
  await prisma.siteAlias.deleteMany();
  await prisma.siteDistinctPair.deleteMany();
  await prisma.site.deleteMany();
  await prisma.revisionPhase.deleteMany();
  await prisma.contractRevision.deleteMany();
  await prisma.contract.deleteMany();
  await prisma.customerContact.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.fiberSegment.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.rateTable.deleteMany();
  await prisma.districtRegionOverride.deleteMany();
  await prisma.province.deleteMany();
  await prisma.region.deleteMany();
}

async function seedRegions() {
  const { regions } = readJson<RegionsFile>("data/regions.json");
  const regionId = new Map<string, string>();

  for (const [i, r] of regions.entries()) {
    const row = await prisma.region.create({
      data: { code: r.code, office: r.office, area: r.area, sortOrder: i + 1 },
    });
    regionId.set(r.code, row.id);
  }

  // จังหวัดปกติ → defaultRegion; จังหวัดแยกอำเภอ: districts_except = เขตปริยาย, districts_only = override
  const overrides: { province: string; district: string; regionCode: string }[] = [];
  for (const r of regions) {
    for (const p of r.provinces) {
      if (typeof p === "string") {
        await prisma.province.create({ data: { name: p, defaultRegionId: regionId.get(r.code)! } });
      } else if (p.districts_except) {
        await prisma.province.create({ data: { name: p.province, defaultRegionId: regionId.get(r.code)! } });
      } else if (p.districts_only) {
        for (const district of p.districts_only) overrides.push({ province: p.province, district, regionCode: r.code });
      }
    }
  }
  for (const o of overrides) {
    const province = await prisma.province.findUniqueOrThrow({ where: { name: o.province } });
    await prisma.districtRegionOverride.create({
      data: { provinceId: province.id, district: o.district, regionId: regionId.get(o.regionCode)! },
    });
  }
  return regionId;
}

async function seedRates() {
  const { rates } = readJson<RatesFile>("data/rates.json");
  for (const r of rates) {
    await prisma.rateTable.create({
      data: {
        serviceType: r.service_type,
        cableTypes: (r.cable ?? []).map((c) => CABLE_MAP[c]),
        rate: String(r.rate),
        unit: r.unit,
        effectiveFrom: d(r.effective_from),
        minRule: r.min_rule
          ? { metric: r.min_rule.metric, thresholdLt: r.min_rule.threshold_lt, add: r.min_rule.add, cap: r.min_rule.cap }
          : undefined,
      },
    });
  }
}

/** สร้างช่วงสาย + core 1..totalCores สถานะ FREE + แถว PENDING (ไม่มีเลข) ตามจำนวน core ที่สัญญาขอ */
async function createSegmentWithPending(opts: {
  nodeA: string;
  nodeB: string;
  cableType: CableType | null;
  distanceKm: string;
  regionId: string;
  province: string;
  district?: string;
  note?: string;
}) {
  const totalCores = 24; // REQUIREMENTS §3: ปกติ 24 — ยังไม่มีข้อมูลจริงของช่วงสายนี้
  return prisma.fiberSegment.create({
    data: {
      nodeA: opts.nodeA,
      nodeB: opts.nodeB,
      cableType: opts.cableType,
      totalCores,
      distanceKm: opts.distanceKm,
      regionId: opts.regionId,
      province: opts.province,
      district: opts.district,
      note: opts.note ?? "จำนวน core ทั้งเส้นใช้ค่าปกติ 24 — รอข้อมูลจริงจาก OFC",
      coreAssignments: {
        create: Array.from({ length: totalCores }, (_, i) => ({ coreNumber: i + 1, status: "FREE" as const })),
      },
    },
  });
}

async function addPendingCores(segmentId: string, lineItemId: string, count: number) {
  await prisma.coreAssignment.createMany({
    data: Array.from({ length: count }, () => ({
      segmentId,
      serviceLineItemId: lineItemId,
      status: "PENDING" as const,
      coreNumber: null,
    })),
  });
}

type Line = {
  serviceType: ServiceType;
  cableType?: CableType;
  origin: string;
  destination?: string;
  quantity?: string;
  quantityUnit?: QuantityUnit;
  circuitCount?: number;
  distanceKm?: string;
  rate?: string;
  monthlyAmount: string;
  note?: string;
  segmentId?: string;
};

const lineData = (lines: Line[]) =>
  lines.map((l, i) => ({
    lineNo: i + 1,
    serviceType: l.serviceType,
    cableType: l.cableType,
    origin: l.origin,
    destination: l.destination,
    quantity: l.quantity,
    quantityUnit: l.quantityUnit,
    circuitCount: l.circuitCount,
    distanceKm: l.distanceKm,
    rate: l.rate,
    monthlyAmount: l.monthlyAmount,
    note: l.note,
    fiberSegmentId: l.segmentId,
  }));

const NOT_IMPORTED = "ยังไม่ได้นำเข้ารายละเอียดเส้นทางจากผนวก — ใช้ยอดรวมตามเอกสาร";

// ───────── บ.2/2569 ราชา โซล่าร์ ─────────
async function seedRajaSolar(regionId: Map<string, string>) {
  const customer = await prisma.customer.create({ data: { companyName: "บริษัท ราชา โซล่าร์ จำกัด" } });
  const r = regionId.get("กฟฉ.3")!;

  const seg1 = await createSegmentWithPending({
    nodeA: "สฟฟ.แรงสูงบุรีรัมย์ (กฟผ.)",
    nodeB: "สฟฟ.บุรีรัมย์ 1",
    cableType: null,
    distanceKm: "1.015",
    regionId: r,
    province: "บุรีรัมย์",
  });
  const seg2 = await createSegmentWithPending({
    nodeA: "สฟฟ.บุรีรัมย์ 2",
    nodeB: "ODF Outdoor ราชา โซล่าร์",
    cableType: null,
    distanceKm: "10.347",
    regionId: r,
    province: "บุรีรัมย์",
  });

  const contract = await prisma.contract.create({
    data: {
      contractNo: "บ.2/2569",
      customerId: customer.id,
      signedDate: d("2026-02-11"),
      startDate: d("2025-10-01"),
      endDate: d("2028-12-31"),
      autoRenewYears: 3,
      guaranteeAmount: "367458.00",
      guaranteeType: "E_LG",
      status: "ACTIVE",
      revisions: {
        create: {
          revisionNo: 0,
          revisionType: "ORIGINAL",
          signedDate: d("2026-02-11"),
          totalContractValue: "3674572.20",
          guaranteeAmount: "367458.00",
          note: "บิลแรกเรียกเก็บย้อนหลัง ต.ค.–ธ.ค. 2568 = 282,659.40",
          phases: {
            create: {
              phaseNo: 1,
              effectiveStart: d("2025-10-01"),
              effectiveEnd: d("2028-12-31"),
              monthlyTotal: "94219.80",
              lineItems: {
                create: lineData([
                  { serviceType: "DARK_FIBER", origin: "สฟฟ.แรงสูงบุรีรัมย์ (กฟผ.)", destination: "สฟฟ.บุรีรัมย์ 1", quantity: "2", quantityUnit: "CORE", distanceKm: "1.015", rate: "1100", monthlyAmount: "2233.00", segmentId: seg1.id },
                  { serviceType: "DARK_FIBER", origin: "สฟฟ.บุรีรัมย์ 2", destination: "ODF Outdoor ราชา โซล่าร์", quantity: "4", quantityUnit: "CORE", distanceKm: "10.347", rate: "1100", monthlyAmount: "45526.80", segmentId: seg2.id },
                  { serviceType: "BANDWIDTH", origin: "สฟฟ.บุรีรัมย์ 1", destination: "สฟฟ.บุรีรัมย์ 2", quantity: "4", quantityUnit: "MBPS", circuitCount: 1, rate: "4115", monthlyAmount: "8230.00" },
                  { serviceType: "BANDWIDTH", origin: "สฟฟ.บุรีรัมย์ 2", destination: "สนญ. (DC)", quantity: "2", quantityUnit: "MBPS", circuitCount: 1, rate: "4115", monthlyAmount: "4115.00" },
                  { serviceType: "BANDWIDTH", origin: "สฟฟ.บุรีรัมย์ 2", destination: "สาขารังสิต (DRC)", quantity: "2", quantityUnit: "MBPS", circuitCount: 1, rate: "4115", monthlyAmount: "4115.00" },
                  { serviceType: "SITE", origin: "สฟฟ.บุรีรัมย์ 1", quantity: "1", quantityUnit: "CABINET", rate: "10000", monthlyAmount: "10000.00" },
                  { serviceType: "SITE", origin: "สฟฟ.บุรีรัมย์ 2", quantity: "2", quantityUnit: "CABINET", rate: "10000", monthlyAmount: "20000.00" },
                ]),
              },
            },
          },
        },
      },
    },
    include: { revisions: { include: { phases: { include: { lineItems: true } } } } },
  });

  const items = contract.revisions[0].phases[0].lineItems;
  await addPendingCores(seg1.id, items.find((i) => i.lineNo === 1)!.id, 2);
  await addPendingCores(seg2.id, items.find((i) => i.lineNo === 2)!.id, 4);
}

// ───────── บ.7/2561 บ้านโป่ง ยูทิลิตี้ ─────────
async function seedBanpong() {
  const customer = await prisma.customer.create({ data: { companyName: "บริษัท บ้านโป่ง ยูทิลิตี้ จำกัด" } });

  await prisma.contract.create({
    data: {
      contractNo: "บ.7/2561",
      customerId: customer.id,
      endDate: d("2028-12-31"),
      guaranteeAmount: "951999.00",
      guaranteeType: "E_LG",
      status: "ACTIVE",
      note: "ยังไม่ได้นำเข้าวันที่ลงนาม/วันเริ่มของสัญญาต้นฉบับ",
      revisions: {
        create: [
          {
            revisionNo: 0,
            revisionType: "ORIGINAL",
            note: "สัญญาต้นฉบับ — ทราบเฉพาะยอดเดิม 163,966/เดือน ยังไม่ได้นำเข้าวันที่และรายละเอียด",
            phases: {
              create: {
                phaseNo: 1,
                monthlyTotal: "163966.00",
                lineItems: {
                  create: lineData([{ serviceType: "DARK_FIBER", origin: "(ยังไม่ได้นำเข้า)", rate: "1100", monthlyAmount: "163966.00", note: NOT_IMPORTED }]),
                },
              },
            },
          },
          {
            revisionNo: 1,
            revisionType: "AMENDMENT",
            totalContractValue: "9519989.16",
            guaranteeAmount: "951999.00",
            note: "ข้อตกลงแก้ไขเพิ่มเติมครั้งที่ 1 — เรียกเก็บ ธ.ค. 2568 = 394,327.29",
            phases: {
              create: {
                phaseNo: 1,
                effectiveStart: d("2025-10-06"),
                effectiveEnd: d("2028-12-31"),
                monthlyTotal: "245116.00",
                lineItems: {
                  create: lineData([
                    { serviceType: "DARK_FIBER", origin: "(ยังไม่ได้นำเข้า)", rate: "1100", monthlyAmount: "163966.00", note: NOT_IMPORTED },
                    { serviceType: "BANDWIDTH", origin: "(ยังไม่ได้นำเข้า)", rate: "4115", monthlyAmount: "41150.00", note: "ยอดรวม Bandwidth ตามเอกสาร (= 10 × 4,115) — ยังไม่ได้นำเข้ารายวงจร" },
                    { serviceType: "SITE", origin: "(ยังไม่ได้นำเข้า)", quantity: "4", quantityUnit: "CABINET", rate: "10000", monthlyAmount: "40000.00", note: "จำนวนตู้คำนวณจากยอด 40,000 / 10,000 — ยังไม่ได้นำเข้าชื่อสถานี" },
                  ]),
                },
              },
            },
          },
        ],
      },
    },
  });
}

// ───────── บ.23/2567 ทรู อินเทอร์เน็ต — เปลี่ยนแปลงครั้งที่ 2 ─────────
async function seedTrue(regionId: Map<string, string>) {
  const customer = await prisma.customer.create({
    data: { companyName: "บริษัท ทรู อินเทอร์เน็ต คอร์ปอเรชั่น จำกัด", customerGroup: "OPERATOR" },
  });
  const r = regionId.get("กฟก.2")!;
  const subNote = "Submarine — จำนวน core ทั้งเส้นใช้ค่าปกติ 24 รอข้อมูลจริง";

  const routes = [
    { nodeA: "ศรีราชา", nodeB: "เกาะสีชัง", km: "10.900", amount: "70850.00", province: "ชลบุรี" },
    { nodeA: "คลองใหญ่", nodeB: "เกาะกูด", km: "34.570", amount: "224705.00", province: "ตราด" },
    { nodeA: "เกาะกูด", nodeB: "เกาะหมาก", km: "16.830", amount: "109395.00", province: "ตราด" },
  ];
  const segs: Awaited<ReturnType<typeof createSegmentWithPending>>[] = [];
  for (const rt of routes) {
    segs.push(
      await createSegmentWithPending({
        nodeA: rt.nodeA,
        nodeB: rt.nodeB,
        cableType: "SUBMARINE",
        distanceKm: rt.km,
        regionId: r,
        province: rt.province,
        note: subNote,
      }),
    );
  }

  const baseLines: Line[] = [
    { serviceType: "DARK_FIBER", origin: "(ยังไม่ได้นำเข้า)", rate: "1100", monthlyAmount: "52544.80", note: NOT_IMPORTED },
    { serviceType: "SUBMARINE", cableType: "SUBMARINE", origin: "(ยังไม่ได้นำเข้า)", rate: "6500", monthlyAmount: "1124955.00", note: NOT_IMPORTED },
    { serviceType: "SITE", origin: "(ยังไม่ได้นำเข้า)", quantity: "2", quantityUnit: "CABINET", rate: "10000", monthlyAmount: "20000.00", note: "จำนวนตู้คำนวณจากยอด 20,000 / 10,000 — ยังไม่ได้นำเข้าชื่อสถานี" },
  ];
  const newSubmarine: Line[] = routes.map((rt, i) => ({
    serviceType: "SUBMARINE",
    cableType: "SUBMARINE",
    origin: rt.nodeA,
    destination: rt.nodeB,
    quantity: "1",
    quantityUnit: "CORE",
    distanceKm: rt.km,
    rate: "6500",
    monthlyAmount: rt.amount,
    note: "จำนวน core = 1 คำนวณจากส่วนต่างระยะที่ 2 (404,950 = 62.30 km × 6,500)",
    segmentId: segs[i].id,
  }));

  const contract = await prisma.contract.create({
    data: {
      contractNo: "บ.23/2567",
      customerId: customer.id,
      endDate: d("2028-12-31"),
      guaranteeAmount: "6644632.00",
      guaranteeType: "E_LG",
      status: "ACTIVE",
      note: "นำเข้าเฉพาะการเปลี่ยนแปลงครั้งที่ 2 — ครั้งที่ 0–1 ยังไม่ได้นำเข้า",
      revisions: {
        create: {
          revisionNo: 2,
          revisionType: "ATTACHMENT_CHANGE",
          totalContractValue: "66446319.30",
          guaranteeAmount: "6644632.00",
          note: "ตัวอย่างการระบุ Core Number ในสัญญา เช่น \"4, 11\", \"12, 14, 16, 19\"",
          phases: {
            create: [
              {
                phaseNo: 1,
                effectiveStart: d("2025-02-19"),
                effectiveEnd: d("2026-09-30"),
                monthlyTotal: "1197499.80",
                lineItems: { create: lineData(baseLines) },
              },
              {
                phaseNo: 2,
                effectiveStart: d("2026-10-01"),
                effectiveEnd: d("2028-12-31"),
                monthlyTotal: "1602449.80",
                lineItems: { create: lineData([...baseLines, ...newSubmarine]) },
              },
            ],
          },
        },
      },
    },
    include: { revisions: { include: { phases: { include: { lineItems: true } } } } },
  });

  const phase2 = contract.revisions[0].phases.find((p) => p.phaseNo === 2)!;
  for (const [i, seg] of segs.entries()) {
    const item = phase2.lineItems.find((li) => li.fiberSegmentId === seg.id)!;
    await addPendingCores(seg.id, item.id, Number(newSubmarine[i].quantity));
  }
}

/** ตรวจว่ายอดรายการรวมของทุกระยะ = monthlyTotal (กันพิมพ์ผิดตอน seed) */
async function verifyPhaseTotals() {
  const phases = await prisma.revisionPhase.findMany({
    include: { lineItems: true, revision: { include: { contract: true } } },
  });
  for (const p of phases) {
    const sum = p.lineItems.reduce((s, li) => s + Math.round(Number(li.monthlyAmount) * 100), 0);
    const expected = Math.round(Number(p.monthlyTotal) * 100);
    if (sum !== expected) {
      throw new Error(
        `${p.revision.contract.contractNo} ครั้งที่ ${p.revision.revisionNo} ระยะ ${p.phaseNo}: รวมรายการ ${sum / 100} ≠ ${expected / 100}`,
      );
    }
  }
  return phases.length;
}

/**
 * ผูกรายการบริการ SITE กับสถานที่ (1 สถานีไฟฟ้า = 1 สถานที่) ตามชื่อที่ normalize แล้ว — กฎเดียวกับ siteForLineTx
 * ชื่อในวงเล็บ เช่น "(ยังไม่ได้นำเข้า)" ไม่ผูก; เขตเริ่มต้น = เขตของสัญญา
 */
async function linkSites() {
  const lines = await prisma.serviceLineItem.findMany({
    where: { serviceType: "SITE" },
    orderBy: { phase: { revision: { revisionNo: "desc" } } },
    select: { id: true, origin: true, phase: { select: { revision: { select: { contract: { select: { regions: { select: { id: true } } } } } } } } },
  });
  const ids = new Map<string, string>();
  for (const l of lines) {
    const name = l.origin.trim().replace(/s+/g, " ");
    if (isPlaceholderSite(name)) continue;
    const nameKey = siteKey(name);
    let siteId = ids.get(nameKey);
    if (!siteId) {
      siteId = (await prisma.site.create({ data: { name, nameKey, regionId: l.phase.revision.contract.regions.length === 1 ? l.phase.revision.contract.regions[0].id : null }, select: { id: true } })).id;
      ids.set(nameKey, siteId);
    }
    await prisma.serviceLineItem.update({ where: { id: l.id }, data: { siteId } });
  }
  return ids.size;
}

async function main() {
  await clear();
  const regionId = await seedRegions();
  await seedRates();
  await seedRajaSolar(regionId);
  await seedBanpong();
  await seedTrue(regionId);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const imported = await seedContractFiles(prisma, regionId, root, today);
  console.log(`นำเข้าสัญญาจาก data/contracts: ${imported} ไฟล์`);
  const n = await verifyPhaseTotals();
  console.log(`สถานที่จากรายการบริการ SITE: ${await linkSites()} แห่ง`);

  const counts = {
    regions: await prisma.region.count(),
    provinces: await prisma.province.count(),
    districtOverrides: await prisma.districtRegionOverride.count(),
    rates: await prisma.rateTable.count(),
    customers: await prisma.customer.count(),
    contracts: await prisma.contract.count(),
    revisions: await prisma.contractRevision.count(),
    phases: n,
    lineItems: await prisma.serviceLineItem.count(),
    fiberSegments: await prisma.fiberSegment.count(),
    coresPending: await prisma.coreAssignment.count({ where: { status: "PENDING" } }),
    coresFree: await prisma.coreAssignment.count({ where: { status: "FREE" } }),
  };
  console.table(counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
