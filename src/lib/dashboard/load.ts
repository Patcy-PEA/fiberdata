import "server-only";
import { db } from "@/lib/db";
import { formatBaht, fromDbDate, Money, monthsBetween, sum, type ServiceType, type YearMonth } from "@/lib/billing";
import { formatDmyBE, formatFullDateTh } from "@/lib/format";
import {
  aggregateRevenue,
  contractRevenueByMonth,
  groupTotals,
  isNearExpiry,
  pctChange,
  SERVICE_GROUPS,
  SERVICE_LABEL,
  summarizeCores,
  totalOf,
  type ContractIn,
  type SegmentCoreIn,
  type ServiceAmounts,
  type ServiceGroup,
} from "./compute";
import {
  CUSTOMER_GROUP_LABEL,
  fmtBahtTh,
  fmtShortTh,
  fmtInt,
  monthLabel,
  MONTHS_TH,
  pct,
  toBE,
  toCE,
  ymOf,
} from "./format";
import { loadHistory } from "@/lib/history/load";
import type { DashboardView, DetailPanel, DetailRow, Tone, TrendPoint } from "./types";

/** สีประจำประเภทบริการ (ชุดเดียวกับหน้าสัญญา — SERVICE_DOT) */
const TYPE_TONE: Record<ServiceType, Tone> = { DARK_FIBER: "yellow", SUBMARINE: "blue", OPGW: "orange", WAVELENGTH: "teal", BANDWIDTH: "pink", SITE: "purple", CONDUIT: "green" };
const GROUP_TONE: Record<ServiceGroup, Tone> = { fiber: "yellow", bw: "pink", site: "purple", duct: "green" };

/** ประวัติที่ดึงมาทั้งหมด (แสดงเต็มในแผง "ประวัติทั้งหมด"; การ์ดหน้าแรกแสดงแค่บางส่วน) */
const HISTORY_LIMIT = 50;

export type Period = "month" | "range" | "year";

export type DashboardQuery = {
  year?: number;
  month?: number;
  region?: string | null;
  /** ช่วงของ "รายได้ตามประเภทบริการ": รายเดือน / ช่วงเดือน (from–month) / ทั้งปี */
  period?: Period;
  from?: number;
};

/** โหลดและคำนวณข้อมูลทั้งหมดของ Dashboard ตามตัวกรอง (เรียกจาก server component ใต้ <Suspense>) */
export async function loadDashboard(q: DashboardQuery, now: Date = new Date()): Promise<DashboardView> {
  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now); // YYYY-MM-DD

  const [regions, contractsRaw, segmentsRaw, coreCounts] = await Promise.all([
    db.region.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        provinces: { orderBy: { name: "asc" } },
        districtOverrides: { include: { province: true } },
      },
    }),
    db.contract.findMany({
      orderBy: { contractNo: "asc" },
      include: {
        customer: true,
        region: { select: { code: true } },
        revisions: {
          include: {
            phases: {
              include: { lineItems: { include: { fiberSegment: { select: { region: { select: { code: true } } } } } } },
            },
          },
        },
      },
    }),
    db.fiberSegment.findMany({ where: { deletedAt: null }, select: { id: true, totalCores: true, region: { select: { code: true } } } }),
    db.coreAssignment.groupBy({ by: ["segmentId", "status"], _count: { _all: true } }),
  ]);

  // ───── สัญญา → ContractIn ─────
  const contracts: ContractIn[] = contractsRaw.map((c) => {
    // เขตของสัญญา = เขตของช่วงสายที่ใช้ ∪ เขตหลักของสัญญา (สำหรับสัญญาที่ไม่มีช่วงสาย เช่น Bandwidth อย่างเดียว)
    const regionCodes = new Set<string>(c.region ? [c.region.code] : []);
    for (const r of c.revisions)
      for (const p of r.phases) for (const li of p.lineItems) if (li.fiberSegment?.region) regionCodes.add(li.fiberSegment.region.code);
    return {
      id: c.id,
      contractNo: c.contractNo,
      customerId: c.customerId,
      customerName: c.customer.companyName,
      customerGroup: c.customer.customerGroup,
      status: c.status,
      signedDate: c.signedDate ? fromDbDate(c.signedDate) : null,
      endDate: c.endDate ? fromDbDate(c.endDate) : null,
      regionCodes: [...regionCodes],
      revisions: c.revisions.map((r) => ({
        revisionNo: r.revisionNo,
        phases: r.phases.map((p) => ({
          phaseNo: p.phaseNo,
          effectiveStart: p.effectiveStart ? fromDbDate(p.effectiveStart) : null,
          effectiveEnd: p.effectiveEnd ? fromDbDate(p.effectiveEnd) : null,
          monthlyTotal: p.monthlyTotal.toString(),
          lines: p.lineItems.map((li) => ({ serviceType: li.serviceType, monthlyAmount: li.monthlyAmount.toString() })),
        })),
      })),
    };
  });

  // ───── ช่วงปี/เดือนที่เลือกได้ ─────
  const earliest = contracts
    .flatMap((c) => c.revisions.flatMap((r) => r.phases.map((p) => p.effectiveStart)))
    .filter((d): d is string => !!d)
    .sort()[0];
  const firstYear = toBE(Number((earliest ?? todayIso).slice(0, 4)));
  const thisYear = toBE(Number(todayIso.slice(0, 4)));
  const years: number[] = [];
  for (let y = thisYear; y >= firstYear; y--) years.push(y);
  const maxMonth: Record<number, number> = Object.fromEntries(years.map((y) => [y, y === thisYear ? Number(todayIso.slice(5, 7)) : 12]));

  // ตัวกรองของการ์ด "รายได้ตามประเภทบริการ" — มีผลเฉพาะการ์ดนั้น
  const year = q.year && years.includes(q.year) ? q.year : thisYear;
  const month = q.month && q.month >= 1 && q.month <= maxMonth[year] ? q.month : maxMonth[year];
  const cardReg = q.region ? regions.find((r) => r.code === q.region) ?? null : null;
  const cardYm = ymOf(year, month);

  // KPI 5 ใบ / การใช้ core / แผงภาพรวม = ทุกเขต ณ เดือนปัจจุบันเสมอ
  const kYear = thisYear;
  const kMonth = maxMonth[thisYear];
  const ym = ymOf(kYear, kMonth);
  const prevYm = monthsBetween(`${toCE(kYear) - 1}-01`, ym).at(-2)!;

  // ───── รายได้ ─────
  // ตั้งแต่ปีแรกที่มีสัญญา (กราฟรายได้รายปี) หรือปีก่อนปีที่เลือก แล้วแต่อันไหนก่อน
  const from: YearMonth = `${Math.min(toCE(firstYear), toCE(year) - 1, toCE(kYear) - 1)}-01`;
  const warnings: string[] = [];
  const perContract = new Map<string, Map<YearMonth, ServiceAmounts>>();
  for (const c of contracts) {
    const r = contractRevenueByMonth(c, from, ym);
    perContract.set(c.id, r.byMonth);
    warnings.push(...r.warnings);
  }

  const scoped = contracts;
  const revenue = aggregateRevenue(perContract, scoped.map((c) => c.id));
  const revOf = (m: YearMonth) => totalOf(revenue.get(m));

  const cur = revOf(ym);
  const prev = revOf(prevYm);
  const mom = pctChange(cur, prev);
  const ytdMonths = monthsBetween(`${toCE(kYear)}-01`, ym);
  const ytd = sum(ytdMonths.map(revOf));
  const last6 = monthsBetween(from, ym).slice(-6);

  const cardScoped = contracts.filter((c) => !cardReg || c.regionCodes.includes(cardReg.code));
  const cardRevenue = aggregateRevenue(perContract, cardScoped.map((c) => c.id));
  const cardRegionLabel = cardReg ? `${cardReg.code} ${cardReg.office}` : "ทุกเขต (12 เขต)";

  // ───── ช่วงของ "รายได้ตามประเภทบริการ" ─────
  const period: Period = q.period === "range" || q.period === "year" ? q.period : "month";
  let fromMonth = month;
  let toMonth = month;
  if (period === "year") {
    fromMonth = 1;
    toMonth = maxMonth[year];
  } else if (period === "range") {
    const f = q.from && q.from >= 1 && q.from <= maxMonth[year] ? q.from : 1;
    [fromMonth, toMonth] = f <= month ? [f, month] : [month, f];
  }
  const periodMonths = monthsBetween(ymOf(year, fromMonth), ymOf(year, toMonth));
  const periodGroups = periodMonths.reduce(
    (acc, m) => {
      const g = groupTotals(cardRevenue.get(m));
      for (const k of Object.keys(acc) as ServiceGroup[]) acc[k] = acc[k].plus(g[k]);
      return acc;
    },
    { fiber: new Money(0), bw: new Money(0), site: new Money(0), duct: new Money(0) } as Record<ServiceGroup, Money>,
  );
  const periodTotal = sum(Object.values(periodGroups));
  const isCurrentYear = year === toBE(Number(todayIso.slice(0, 4)));
  const periodLabel =
    period === "month"
      ? `${MONTHS_TH[month - 1]} ${year}`
      : period === "year" && !(isCurrentYear && toMonth < 12)
        ? `ทั้งปี ${year}`
        : `${MONTHS_TH[fromMonth - 1]} – ${MONTHS_TH[toMonth - 1]} ${year}${period === "year" ? " (ถึงปัจจุบัน)" : ""}`;
  // กราฟในแผงบริการ: ถ้าเลือกหลายเดือนแสดงรายเดือนในช่วงนั้น (สูงสุด 12) ไม่เช่นนั้น 6 เดือนล่าสุด
  const chartMonths = periodMonths.length > 1 ? periodMonths : monthsBetween(from, cardYm).slice(-6);

  const regionLabel = "ทุกเขต (12 เขต)";
  const scopeLabel = `ภาพรวม ${MONTHS_TH[kMonth - 1]} ${kYear} · ทุกเขต`;

  // ───── core ─────
  const countsBySeg = new Map<string, SegmentCoreIn["counts"]>();
  for (const row of coreCounts) {
    const m = countsBySeg.get(row.segmentId) ?? {};
    m[row.status] = row._count._all;
    countsBySeg.set(row.segmentId, m);
  }
  const segIn: SegmentCoreIn[] = segmentsRaw.map((s) => ({
    regionCode: s.region?.code ?? null,
    totalCores: s.totalCores,
    counts: countsBySeg.get(s.id) ?? {},
  }));
  const coreAll = summarizeCores(segIn);

  // ───── สัญญา / บริษัท ─────
  const newThisYear = scoped.filter((c) => c.signedDate && toBE(Number(c.signedDate.slice(0, 4))) === kYear);
  const newPrevYear = scoped.filter((c) => c.signedDate && toBE(Number(c.signedDate.slice(0, 4))) === kYear - 1).length;
  const parties = new Map(scoped.map((c) => [c.customerId, c]));
  const currentMonthly = (c: ContractIn) => totalOf(perContract.get(c.id)?.get(ym));

  // ───── panels ─────
  const panels: Record<string, DetailPanel> = {};
  const formatNum = (v: Money, dp: number) =>
    v.toNumber().toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const chart = (
    vals: Money[],
    labels: string[],
    tone: Tone,
    title: string,
    aria: string,
    opts: { active?: number; keys?: string[] } = {},
  ): DetailPanel["chart"] => {
    const activeIdx = opts.active ?? vals.length - 1;
    const max = Math.max(...vals.map((v) => v.toNumber()), 0.0001);
    // หน่วยของตัวเลขบนแท่ง (ระบุในหัวกราฟ) — แท่งแคบ ใส่หน่วยทุกแท่งไม่พอ
    const [div, unit, dp] = max >= 1_000_000 ? [1_000_000, "ล้านบาท", 2] : [1_000, "พันบาท", 1];
    return {
      title: `${title} (${unit})`,
      aria,
      tone,
      bars: vals.map((v, i) => ({
        label: labels[i],
        display: formatNum(v.dividedBy(div), dp),
        pct: Math.max(3, Math.round((v.toNumber() / max) * 100)),
        active: i === activeIdx,
        panelKey: opts.keys?.[i],
      })),
    };
  };
  const svcRows = (amounts: Record<ServiceGroup, Money>, total: Money, of = "รายได้เดือนนี้"): DetailRow[] =>
    SERVICE_GROUPS.map((g) => ({
      label: g.label,
      value: fmtBahtTh(amounts[g.key]),
      sub: `${pct(amounts[g.key].toNumber(), total.toNumber())}% ของ${of}`,
      barPct: pct(amounts[g.key].toNumber(), total.toNumber()),
      tone: GROUP_TONE[g.key],
    }));
  const dataNote =
    "ยอดเรียกเก็บตามตารางค่าบริการในสัญญา (ไม่รวม VAT)" +
    (warnings.length ? ` · มี ${warnings.length} ระยะที่ยังไม่มีวันที่จึงไม่นับรวม` : "");

  // รายได้รายเดือน: กดแท่งในกราฟเพื่อดูเดือนอื่น (panel "rev" = เดือนปัจจุบัน, "rev:YYYY-MM" = เดือนอื่น)
  const revKey = (m: YearMonth) => (m === ym ? "rev" : `rev:${m}`);
  const shortMonth = (m: YearMonth) => MONTHS_TH[Number(m.slice(5)) - 1];
  const revPanel = (m: YearMonth): DetailPanel => {
    const total = revOf(m);
    const idx = last6.indexOf(m);
    const prevM = monthsBetween(from, m).at(-2);
    const change = prevM ? pctChange(total, revOf(prevM)) : null;
    return {
      eyebrow: "รายได้",
      title: `รายได้เดือน ${monthLabel(m)}`,
      subtitle: regionLabel,
      big: { label: "ยอดเรียกเก็บ (ไม่รวม VAT)", value: fmtBahtTh(total) },
      chart: chart(
        last6.map(revOf),
        last6.map(shortMonth),
        "navy",
        "แนวโน้ม 6 เดือน",
        `รายได้ 6 เดือนล่าสุด: ${last6.map((x) => `${monthLabel(x)} ${fmtShortTh(revOf(x))}`).join(", ")}`,
        { active: idx, keys: last6.map(revKey) },
      ),
      rowsTitle: "แยกตามประเภทบริการ",
      rows: svcRows(groupTotals(revenue.get(m)), total, m === ym ? "รายได้เดือนนี้" : `รายได้เดือน ${shortMonth(m)}`),
      kv:
        change === null
          ? undefined
          : [{ k: "เทียบเดือนก่อน", v: `${change >= 0 ? "+" : ""}${change.toFixed(1)}%` }],
      note: dataNote,
    };
  };
  for (const m of new Set([...last6, ...ytdMonths])) panels[revKey(m)] = revPanel(m);

  // รายได้รายปี: กราฟแท่งทุกปี (ปีล่าสุดถึงเดือนปัจจุบัน) กดแท่งเพื่อดูปีนั้น
  // panel "ytd" = ปีปัจจุบัน, "ytd:2568" = ปีอื่น
  const ytdKey = (y: number) => (y === kYear ? "ytd" : `ytd:${y}`);
  const chartYears = years.slice(0, 6).reverse(); // 6 ปีล่าสุด — มากกว่านี้แท่งแคบเกินอ่าน
  const monthsOfYear = (y: number) => monthsBetween(`${toCE(y)}-01`, y === kYear ? ym : `${toCE(y)}-12`);
  const yearTotal = (y: number) => sum(monthsOfYear(y).map(revOf));
  const yearBarLabel = (y: number) => (y === kYear ? `${y}\n(ถึง ${MONTHS_TH[kMonth - 1]})` : String(y));
  const yearPanel = (y: number): DetailPanel => {
    const months = monthsOfYear(y);
    const vals = months.map(revOf);
    const total = sum(vals);
    const g = months.reduce(
      (acc, m) => {
        const t = groupTotals(revenue.get(m));
        for (const k of Object.keys(acc) as ServiceGroup[]) acc[k] = acc[k].plus(t[k]);
        return acc;
      },
      { fiber: new Money(0), bw: new Money(0), site: new Money(0), duct: new Money(0) },
    );
    const maxIdx = vals.reduce((bi, v, i, a) => (v.gt(a[bi]) ? i : bi), 0);
    const current = y === kYear;
    return {
      eyebrow: "รายได้",
      title: current ? `รายได้สะสมปี ${y}` : `รายได้ปี ${y}`,
      subtitle: `ม.ค. – ${MONTHS_TH[current ? kMonth - 1 : 11]} · ${regionLabel}`,
      big: { label: current ? "รวมสะสม" : "รวมทั้งปี", value: fmtBahtTh(total) },
      chart: chart(
        chartYears.map(yearTotal),
        chartYears.map(yearBarLabel),
        "gold",
        "รายได้ 6 ปีล่าสุด",
        `รายได้รายปี: ${chartYears.map((x) => `${yearBarLabel(x).replace("\n", " ")} ${fmtShortTh(yearTotal(x))}`).join(", ")}`,
        { active: chartYears.indexOf(y), keys: chartYears.map(ytdKey) },
      ),
      kv: [
        { k: "เฉลี่ยต่อเดือน", v: fmtShortTh(total.dividedBy(months.length)) },
        { k: "เดือนสูงสุด", v: MONTHS_TH[Number(months[maxIdx].slice(5)) - 1] },
        ...SERVICE_GROUPS.map((x) => ({ k: `${x.label} ${current ? "สะสม" : "ทั้งปี"}`, v: fmtShortTh(g[x.key]) })),
      ],
      note: dataNote,
    };
  };
  for (const y of chartYears) panels[ytdKey(y)] = yearPanel(y);

  panels.new = {
    eyebrow: "สัญญา",
    title: `สัญญาใหม่ปี ${kYear}`,
    subtitle: `${regionLabel} · ${newThisYear.length} สัญญา (นับจากวันที่ลงนาม)`,
    rowsTitle: "รายการสัญญา",
    rows: newThisYear.map((c) => ({
      label: c.contractNo,
      label2: c.customerName,
      value: `${formatBaht(currentMonthly(c))} บาท/เดือน`,
      sub: `${c.regionCodes.join(", ") || "ไม่ระบุเขต"} · ลงนาม ${formatDmyBE(c.signedDate)}`,
    })),
    emptyRowsText: "ยังไม่มีสัญญาใหม่ในขอบเขตนี้",
  };

  const active = scoped.filter((c) => c.status === "ACTIVE");
  const near = active.filter((c) => isNearExpiry(c.endDate, todayIso));
  const servicesOf = (c: ContractIn) => {
    const a = perContract.get(c.id)?.get(ym);
    return SERVICE_GROUPS.filter((g) => !groupTotals(a)[g.key].isZero()).map((g) => g.label);
  };
  const contractRow = (c: ContractIn): DetailRow => ({
    label: c.contractNo,
    href: `/contracts/${c.id}`,
    label2: c.customerName,
    value: currentMonthly(c).isZero() ? "—" : `${formatBaht(currentMonthly(c))} บาท/เดือน`,
    sub: [c.status === "ACTIVE" ? (isNearExpiry(c.endDate, todayIso) ? "ใกล้ครบกำหนด" : "ใช้งาน") : c.status === "CANCELLED" ? "ยกเลิก" : "หมดอายุ", ...servicesOf(c)].join(" · "),
  });
  // ตามเขต: แสดงครบ 12 เขต + สัญญาที่ยังระบุเขตไม่ได้
  const byRegionRows: DetailRow[] = regions.map((r) => {
    const list = contracts.filter((c) => c.regionCodes.includes(r.code));
    return {
      label: `${r.code} ${r.office}`,
      value: `${list.length} สัญญา`,
      barPct: pct(list.length, Math.max(1, contracts.length)),
      tone: "navy" as Tone,
      regionIndex: r.sortOrder,
      children: list.map(contractRow),
      childrenLabel: `รายชื่อสัญญาใน ${r.code}`,
    };
  });
  const noRegion = contracts.filter((c) => c.regionCodes.length === 0);
  if (noRegion.length) {
    byRegionRows.push({
      label: "ยังไม่ระบุเขต",
      value: `${noRegion.length} สัญญา`,
      sub: "ยังไม่มีช่วงสายที่ผูกกับรายการบริการ",
      tone: "muted",
      children: noRegion.map(contractRow),
      childrenLabel: "รายชื่อสัญญาที่ยังไม่ระบุเขต",
    });
  }
  panels.all = {
    eyebrow: "สัญญา",
    title: "สัญญาทั้งหมด",
    subtitle: regionLabel,
    big: { label: "จำนวนสัญญา", value: fmtInt(scoped.length) },
    rowsTitle: "ตามเขต (12 เขต) · กดเพื่อดูรายชื่อบริษัท",
    rows: byRegionRows,
  };

  const groupCounts = new Map<string, number>();
  for (const c of parties.values()) {
    const label = c.customerGroup ? CUSTOMER_GROUP_LABEL[c.customerGroup] : "ยังไม่ระบุกลุ่ม";
    groupCounts.set(label, (groupCounts.get(label) ?? 0) + 1);
  }
  panels.party = {
    eyebrow: "บริษัท",
    title: "บริษัทตามกลุ่ม",
    subtitle: regionLabel,
    big: { label: "จำนวนบริษัท", value: fmtInt(parties.size) },
    rowsTitle: "กลุ่มบริษัท",
    rows: [...groupCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, n]) => ({ label, value: `${n} ราย`, barPct: pct(n, parties.size), tone: "navy" as Tone })),
  };

  for (const g of SERVICE_GROUPS) {
    const top = cardScoped
      .map((c) => {
        const months = periodMonths.map((m) => perContract.get(c.id)?.get(m));
        const v = sum(months.map((a) => groupTotals(a)[g.key]));
        const types = g.types.filter((t) => months.some((a) => a && !a[t].isZero())).map((t) => SERVICE_LABEL[t]);
        return { c, v, types };
      })
      .filter((x) => !x.v.isZero())
      .sort((a, b) => b.v.comparedTo(a.v));
    panels[`svc:${g.key}`] = {
      eyebrow: "บริการ",
      title: `รายได้ ${g.label}`,
      subtitle: `${periodLabel} · ${cardRegionLabel}`,
      big: {
        label: `${pct(periodGroups[g.key].toNumber(), periodTotal.toNumber())}% ของรายได้${period === "month" ? "เดือนนี้" : "ในช่วงที่เลือก"}`,
        value: fmtBahtTh(periodGroups[g.key]),
      },
      chart: chart(
        chartMonths.map((m) => groupTotals(cardRevenue.get(m))[g.key]),
        chartMonths.map((m) => MONTHS_TH[Number(m.slice(5)) - 1]),
        GROUP_TONE[g.key],
        periodMonths.length > 1 ? "รายเดือนในช่วงที่เลือก" : "แนวโน้ม 6 เดือน",
        `แนวโน้มรายได้ ${g.label}`,
      ),
      rowsTitle: `สัญญาที่มีรายได้สูงสุด (${period === "month" ? "ต่อเดือน" : "รวมในช่วง"})`,
      rows: top.slice(0, 5).map((x) => ({ label: x.c.contractNo, label2: x.c.customerName, value: fmtBahtTh(x.v), sub: x.types.join(" · ") })),
      emptyRowsText: "ไม่มีรายได้จากบริการนี้ในขอบเขตที่เลือก",
      note: dataNote,
    };
    // กลุ่มที่มีหลายประเภท (Fiber optic): แจกแจงรายได้แยกตามประเภท (Dark Fiber / Submarine / OPGW / Wavelength) แสดงก่อนรายชื่อสัญญา
    if (g.types.length > 1) {
      const byType = g.types.map((t) => ({
        t,
        v: sum(cardScoped.flatMap((c) => periodMonths.map((m) => perContract.get(c.id)?.get(m)?.[t] ?? new Money(0)))),
        n: cardScoped.filter((c) => periodMonths.some((m) => !(perContract.get(c.id)?.get(m)?.[t] ?? new Money(0)).isZero())).length,
      }));
      const groupSum = sum(byType.map((x) => x.v));
      const panel = panels[`svc:${g.key}`];
      panel.sections = [{ title: panel.rowsTitle!, rows: panel.rows! }];
      panel.rowsTitle = "แยกตามประเภทบริการ";
      panel.rows = byType.map((x) => ({
        label: SERVICE_LABEL[x.t],
        value: fmtBahtTh(x.v),
        sub: x.v.isZero() ? "ไม่มีรายได้ในช่วงนี้" : `${pct(x.v.toNumber(), groupSum.toNumber())}% ของ ${g.label} · ${fmtInt(x.n)} สัญญา`,
        barPct: pct(x.v.toNumber(), groupSum.toNumber()),
        tone: TYPE_TONE[x.t],
      }));
    }
  }

  panels.core = {
    eyebrow: "โครงข่าย",
    title: "การใช้ core ตามเขต",
    subtitle: "เรียงตามรหัสเขต",
    rowsTitle: "12 เขต กฟภ.",
    rows: regions.map((r) => {
      const s = summarizeCores(segIn.filter((x) => x.regionCode === r.code));
      return {
        label: `${r.code} ${r.office}`,
        value: s.total ? `${pct(s.inUse, s.total)}%` : "—",
        sub: s.total
          ? `ใช้งาน ${fmtInt(s.inUse)} · รอระบุ ${fmtInt(s.pending)} · ทั้งหมด ${fmtInt(s.total)} core`
          : "ยังไม่มีข้อมูลช่วงสาย",
        barPct: pct(s.inUse, s.total),
        tone: "navy" as Tone,
        regionIndex: r.sortOrder,
      };
    }),
  };

  // ───── ประวัติ (AuditLog) ─────
  // แปลงเป็นข้อความภาษาไทยในโมดูลกลาง `lib/history` (ใช้ร่วมกับหน้าเส้นทาง Fiber / Bandwidth)
  const hist = await loadHistory({}, HISTORY_LIMIT, now);
  panels.histAll = {
    eyebrow: "ประวัติการแก้ไข",
    title: "ประวัติทั้งหมด",
    subtitle: `บันทึกการเปลี่ยนแปลงล่าสุด ${hist.length} รายการ · กดแถวเพื่อดูรายละเอียด`,
    rowsTitle: "ล่าสุด",
    history: hist.map((h) => h.item),
    emptyRowsText: "ยังไม่มีประวัติการแก้ไข",
  };

  // ───── KPI ─────
  const up = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
  const kpis: DashboardView["kpis"] = [
    { id: "ytd", label: `รายได้สะสมปี ${kYear}`, value: fmtShortTh(ytd), deltaTone: "none", note: `ม.ค. – ${MONTHS_TH[kMonth - 1]} ${kYear}`, icon: "bars", tone: "gold" },
    {
      id: "rev",
      label: `รายได้เดือน ${MONTHS_TH[kMonth - 1]} ${kYear}`,
      value: fmtShortTh(cur),
      delta: mom === null ? "—" : `${up(Number(mom.toFixed(1)))}%`,
      deltaTone: mom === null ? "none" : mom < 0 ? "down" : "up",
      note: "จากเดือนก่อน",
      icon: "coin",
      tone: "gold",
    },
    {
      id: "new",
      label: `สัญญาใหม่ปี ${kYear}`,
      value: fmtInt(newThisYear.length),
      delta: newPrevYear ? up(newThisYear.length - newPrevYear) : undefined,
      deltaTone: !newPrevYear ? "none" : newThisYear.length < newPrevYear ? "down" : "up",
      note: newPrevYear ? "จากปีก่อน" : "สัญญา",
      icon: "cal",
      tone: "navy",
    },
    {
      id: "all",
      label: "สัญญาทั้งหมด",
      value: fmtInt(scoped.length),
      deltaTone: "none",
      // ใช้งาน + ยกเลิก (+ ใกล้ครบกำหนดเมื่อมี)
      note: [
        `ใช้งาน ${active.length}`,
        `ยกเลิก ${scoped.filter((c) => c.status === "CANCELLED").length}`,
        ...(near.length ? [`ใกล้ครบกำหนด ${near.length}`] : []),
      ].join(" · "),
      icon: "doc",
      tone: "navy",
    },
    { id: "party", label: "จำนวนบริษัท", value: fmtInt(parties.size), deltaTone: "none", note: "บริษัท / หน่วยงาน", icon: "org", tone: "navy" },
  ];

  // ───── การ์ดข้อมูลเขต + รายได้ตามประเภทบริการ (ใช้ตัวกรองเดียวกัน: เขต/ทุกเขต + ช่วงเวลา) ─────
  const scopeCore = summarizeCores(cardReg ? segIn.filter((s) => s.regionCode === cardReg.code) : segIn);
  const endMonthly = (c: ContractIn) => totalOf(perContract.get(c.id)?.get(cardYm));
  const scopeRows = [...cardScoped]
    .sort((a, b) => endMonthly(b).comparedTo(endMonthly(a)) || a.contractNo.localeCompare(b.contractNo, "th"))
    .map((c) => ({
      ...contractRow(c),
      value: endMonthly(c).isZero() ? "—" : `${formatBaht(endMonthly(c))} บาท/เดือน`,
    }));
  let provinces = "รวมทุกเขต กฟภ. (กฟก. · กฟฉ. · กฟต. · กฟน.)";
  if (cardReg) {
    const provNames = cardReg.provinces.map((p) => {
      const except = regions.flatMap((r) => r.districtOverrides.filter((o) => o.provinceId === p.id).map((o) => o.district));
      return except.length ? `${p.name} (ยกเว้น อ.${except.join(", อ.")})` : p.name;
    });
    const extra = cardReg.districtOverrides.map((o) => `${o.province.name} (อ.${o.district})`);
    provinces = [...provNames, ...extra].join(" · ");
  }
  // ระบุเดือน/ปีที่เลือกเสมอ เช่น "รายได้ ส.ค. 2569", "รายได้ ม.ค. – มี.ค. 2569", "รายได้ทั้งปี 2568"
  const revenueLabel = periodLabel.startsWith("ทั้งปี") ? `รายได้${periodLabel}` : `รายได้ ${periodLabel}`;
  const region: DashboardView["region"] = {
    code: cardReg?.code ?? null,
    index: cardReg?.sortOrder ?? 0,
    short: cardReg ? cardReg.code.replace("กฟ", "") : "ทั้งหมด",
    title: cardReg ? `${cardReg.code} ${cardReg.office}` : "ทุกเขต (12 เขต)",
    provinces,
    stats: [
      { k: revenueLabel, v: fmtShortTh(periodTotal) },
      { k: "จำนวนสัญญา", v: fmtInt(cardScoped.length) },
      { k: "บริษัท", v: fmtInt(new Set(cardScoped.map((c) => c.customerId)).size) },
      { k: "ใช้ core", v: scopeCore.total ? `${pct(scopeCore.inUse, scopeCore.total)}%` : "—" },
    ],
    topContracts: scopeRows.slice(0, 3),
    contractCount: scopeRows.length,
  };
  panels.scopeContracts = {
    eyebrow: "สัญญา",
    title: `สัญญาใน${cardReg ? ` ${cardReg.code} ${cardReg.office}` : "ทุกเขต"}`,
    subtitle: `${scopeRows.length} สัญญา · ค่าบริการ ณ ${monthLabel(cardYm)} เรียงจากมากไปน้อย`,
    rowsTitle: "รายการสัญญา",
    rows: scopeRows,
    emptyRowsText: "ยังไม่มีสัญญาในขอบเขตนี้",
  };

  // ───── กราฟแนวโน้มรายได้ (ทุกเขต): รายปี + รายเดือนของแต่ละปี พร้อมยอดช่วงเดียวกันของปีก่อนไว้เทียบ ─────
  const trendPoint = (key: string, label: string, ms: YearMonth[], prevMs: YearMonth[] | null, panelKey?: string): TrendPoint => {
    const parts = (list: YearMonth[]) =>
      SERVICE_GROUPS.map((g) => sum(list.map((m) => groupTotals(revenue.get(m))[g.key])));
    const p = parts(ms);
    const total = sum(p);
    const prevTotal = prevMs ? sum(parts(prevMs)) : null;
    const ch = prevTotal ? pctChange(total, prevTotal) : null;
    return {
      key,
      label,
      total: total.toNumber(),
      parts: p.map((x) => x.toNumber()),
      text: `${fmtInt(Math.round(total.toNumber()))} บาท`,
      partTexts: p.map((x) => `${fmtInt(Math.round(x.toNumber()))} บาท`),
      prev: prevTotal ? prevTotal.toNumber() : null,
      delta: ch === null ? null : `${ch >= 0 ? "+" : ""}${ch.toFixed(1)}%`,
      deltaTone: ch === null || Math.abs(ch) < 0.05 ? "flat" : ch > 0 ? "up" : "down",
      panelKey,
    };
  };
  const trendYears = years.slice(0, 8).reverse(); // ปีเก่า → ใหม่ (8 ปีล่าสุด — มากกว่านี้แท่งแคบเกินอ่าน)
  const trend: DashboardView["trend"] = {
    groups: SERVICE_GROUPS.map((g) => ({ key: g.key, label: g.label, tone: GROUP_TONE[g.key] })),
    years: trendYears.map((y) => {
      const cut = y === kYear ? ym.slice(5) : "12"; // ปีปัจจุบันเทียบกับปีก่อน "ถึงเดือนเดียวกัน"
      return trendPoint(
        String(y),
        yearBarLabel(y),
        monthsOfYear(y),
        y > firstYear ? monthsBetween(`${toCE(y) - 1}-01`, `${toCE(y) - 1}-${cut}` as YearMonth) : null,
        panels[ytdKey(y)] ? ytdKey(y) : undefined,
      );
    }),
    months: Object.fromEntries(
      trendYears.map((y) => [
        y,
        Array.from({ length: 12 }, (_, i) => {
          const mo = i + 1;
          if (y === kYear && mo > kMonth) return null;
          const k = revKey(ymOf(y, mo));
          return trendPoint(`${y}-${mo}`, MONTHS_TH[i], [ymOf(y, mo)], y > firstYear ? [ymOf(y - 1, mo)] : null, panels[k] ? k : undefined);
        }),
      ]),
    ),
  };

  const totalPeriod = periodTotal.toNumber();
  return {
    todayLabel: formatFullDateTh(now),
    scopeLabel,
    periodLabel,
    filters: {
      year,
      month,
      period,
      fromMonth,
      toMonth,
      regionCode: cardReg?.code ?? null,
      years,
      maxMonth,
      regions: regions.map((r) => ({ code: r.code, office: r.office, index: r.sortOrder })),
    },
    region,
    kpis,
    trend,
    services: SERVICE_GROUPS.map((g) => ({
      key: g.key,
      label: g.label,
      tone: GROUP_TONE[g.key],
      full: fmtBahtTh(periodGroups[g.key]),
      pct: pct(periodGroups[g.key].toNumber(), totalPeriod),
    })),
    revTotalFull: fmtBahtTh(periodTotal),
    core: {
      pct: coreAll.total ? `${pct(coreAll.inUse, coreAll.total)}%` : "—",
      sub: coreAll.total
        ? `${fmtInt(coreAll.total)} core ใน ${coreAll.segments} ช่วงสาย${coreAll.reserved || coreAll.faulty ? ` · จอง ${coreAll.reserved} · ชำรุด ${coreAll.faulty}` : ""}`
        : "ยังไม่มีข้อมูลช่วงสายในขอบเขตนี้",
      aria: `ใช้งาน ${coreAll.inUse} รอระบุ ${coreAll.pending} ว่าง ${coreAll.free} จากทั้งหมด ${coreAll.total} core`,
      usedPct: coreAll.total ? (coreAll.inUse / coreAll.total) * 100 : 0,
      pendingPct: coreAll.total ? (coreAll.pending / coreAll.total) * 100 : 0,
      inUse: fmtInt(coreAll.inUse),
      pending: fmtInt(coreAll.pending),
      free: fmtInt(coreAll.free),
    },
    history: hist.slice(0, 3).map((h) => h.item),
    panels,
    warnings,
  };
}
