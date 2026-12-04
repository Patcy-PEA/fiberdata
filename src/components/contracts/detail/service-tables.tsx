import Link from "next/link";
import type { ReactNode } from "react";
import type { ContractPort } from "@/lib/bandwidth/load";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { D, formatBaht, sum } from "@/lib/billing";
import type { CoreAssignTarget } from "@/lib/contracts/load-cores";
import type { LineItemRow } from "@/lib/contracts/load-detail";
import type { ServiceType } from "@/generated/prisma/enums";
import type { ServiceGroup, ServiceGroupKind } from "@/lib/contracts/view";
import { cn } from "@/lib/utils";
import { card, pill } from "./bits";
import { CoreNumbers } from "./core-assign";
import { PendingPorts } from "./port-assign";

type PortContract = { id: string; contractNo: string; companyName: string };

/** วงกลมเลขข้อ — สีตามประเภทบริการ (ตรงกับจุดสีในรายการ/ตัวกรอง); สีอ่อน (ทอง, ทราย) ใช้ตัวอักษร primary */
const CIRCLE: Record<ServiceType, string> = {
  DARK_FIBER: "bg-svc-df text-white",
  SUBMARINE: "bg-svc-sub text-white",
  OPGW: "bg-svc-opgw text-white",
  WAVELENGTH: "bg-svc-wl text-white",
  BANDWIDTH: "bg-svc-bw text-primary",
  SITE: "bg-svc-site text-white",
  CONDUIT: "bg-svc-duct text-primary",
};

/** ตัวเลขที่ไม่ใช่เงิน (core, km, Mbps) — แสดงเท่านั้น ไม่นำไปคำนวณ */
const num = (v: string | number | null, max = 3) => (v == null || v === "" ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: max }));

type Col = { head: string; cell: (l: LineItemRow) => ReactNode };

/** คอลัมน์กลางตามประเภท (ระหว่างชื่อเส้นทางกับ บาท/เดือน) */
const COLS: Record<ServiceGroupKind, { name: string; cols: Col[] }> = {
  ROUTE: {
    name: "ต้นทาง – ปลายทาง",
    cols: [
      { head: "core", cell: (l) => num(l.quantity, 0) },
      { head: "km", cell: (l) => num(l.distanceKm) },
    ],
  },
  WAVELENGTH: {
    name: "ต้นทาง – ปลายทาง",
    cols: [
      { head: "ความยาวคลื่น", cell: (l) => num(l.quantity, 0) },
      { head: "km", cell: (l) => num(l.distanceKm) },
    ],
  },
  BANDWIDTH: {
    name: "ต้นทาง – ปลายทาง",
    cols: [
      { head: "วงจร", cell: (l) => num(l.circuitCount ?? 1, 0) },
      { head: "Mbps", cell: (l) => num(l.quantity, 2) },
    ],
  },
  SITE: { name: "ชื่อสถานที่", cols: [{ head: "จำนวน", cell: (l) => num(l.quantity ?? 1, 2) }] },
  CONDUIT: {
    name: "ต้นทาง – ปลายทาง",
    cols: [
      { head: "ท่อย่อย", cell: (l) => num(l.quantity, 0) },
      { head: "km", cell: (l) => num(l.distanceKm) },
    ],
  },
};

/** shareRatio = 1/n → n; ไม่มี/เท่ากับ 1 → null */
function shareDivisor(shareRatio: string | null): number | null {
  const r = Number(shareRatio);
  if (!shareRatio || !(r > 0 && r < 1)) return null;
  return Math.round(1 / r);
}

const th = "px-3 py-2 text-xs font-medium whitespace-nowrap text-ink-muted";
const td = "px-3 py-2.5 align-top";

function RouteName({ l, href }: { l: LineItemRow; href: string }) {
  return (
    <Link
      href={href}
      className="break-words text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring"
    >
      {l.origin}
      {l.destination && (
        <>
          {" "}
          <span className="text-ink-subtle">→</span> {l.destination}
        </>
      )}
    </Link>
  );
}

/** port ของเส้นทางบนอุปกรณ์ในหน้า Bandwidth — ลิงก์ไปหน้าอุปกรณ์ */
function BandwidthPorts({ ports }: { ports: ContractPort[] }) {
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-muted">
      {ports.map((p) => (
        <Link
          key={`${p.deviceId}-${p.portNo}`}
          href={`/bandwidth/devices/${p.deviceId}`}
          className="rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {p.siteName} · {p.deviceName} port {p.portNo}
        </Link>
      ))}
    </p>
  );
}

function ServiceCard({ g, assign, bwPorts, bwTargets, bwRouteNames, contract }: { g: ServiceGroup; assign?: Record<string, CoreAssignTarget>; bwPorts?: Record<string, ContractPort[]>; bwTargets?: Record<string, PickDevice[]>; bwRouteNames?: Record<string, string>; contract: PortContract }) {
  const spec = COLS[g.kind];
  const span = spec.cols.length + 1;
  return (
    <section aria-labelledby={`svc-${g.no}`} className={cn(card, "overflow-hidden")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-divider px-4 py-3">
        <span aria-hidden="true" className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", CIRCLE[g.serviceType])}>
          {g.no}
        </span>
        <h3 id={`svc-${g.no}`} className="text-base font-semibold text-primary">
          {g.label}
        </h3>
        {g.rateLabel && <span className="ml-auto rounded-lg bg-brand-purple-soft px-2 py-1 text-xs whitespace-nowrap text-primary tabular-nums">{g.rateLabel}</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-brand-purple-soft">
            <tr>
              <th scope="col" className={cn(th, "w-8 pl-4 text-left")}>
                <span className="sr-only">ลำดับ</span>
              </th>
              <th scope="col" className={cn(th, "text-left")}>
                {spec.name}
              </th>
              {spec.cols.map((c) => (
                <th key={c.head} scope="col" className={cn(th, "text-center")}>
                  {c.head}
                </th>
              ))}
              <th scope="col" className={cn(th, "pr-4 text-right")}>
                บาท/เดือน
              </th>
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r, i) => (
              <tr key={r.line.id} className={cn("border-t border-divider", r.isNew && "bg-success/5")}>
                <td className={cn(td, "pl-4 text-ink-subtle tabular-nums")}>{i + 1}</td>
                <td className={td}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <RouteName l={r.line} href={r.href} />
                    {r.isNew && <span className={cn(pill, "h-5 bg-success/10 px-2 text-success")}>ใหม่</span>}
                  </div>
                  {g.kind === "ROUTE" && (r.line.cores.numbered.length > 0 || r.line.cores.pending > 0) && (
                    <CoreNumbers numbered={r.line.cores.numbered} pending={r.line.cores.pending} href={r.href} target={assign?.[r.line.id]} />
                  )}
                  {g.kind === "BANDWIDTH" && r.line.bandwidthRouteId && (
                    <>
                      {!!bwPorts?.[r.line.bandwidthRouteId]?.length && <BandwidthPorts ports={bwPorts[r.line.bandwidthRouteId]} />}
                      {/* 1 วงจร = 1 port: ระบุไม่ครบจำนวนวงจรยังขึ้น "รอระบุ port" */}
                      {(bwPorts?.[r.line.bandwidthRouteId]?.length ?? 0) < (r.line.circuitCount ?? 1) && (
                        <p className="mt-1">
                          <PendingPorts
                            routeId={r.line.bandwidthRouteId}
                            routeName={bwRouteNames?.[r.line.bandwidthRouteId] ?? ""}
                            href={r.href}
                            contract={contract}
                            left={(r.line.circuitCount ?? 1) - (bwPorts?.[r.line.bandwidthRouteId]?.length ?? 0)}
                            devices={bwTargets?.[r.line.bandwidthRouteId]}
                          />
                        </p>
                      )}
                    </>
                  )}
                  {r.line.sharedWith.length > 0 && <p className="mt-1 text-xs break-words text-ink-muted">ใช้ร่วมกับ: {r.line.sharedWith.map((x) => x.companyName).join(", ")}</p>}
                  {!g.rateLabel && r.line.rate && <p className="mt-1 text-xs text-ink-muted tabular-nums">อัตรา {formatBaht(r.line.rate)} บาท</p>}
                </td>
                {spec.cols.map((c) => (
                  <td key={c.head} className={cn(td, "text-center whitespace-nowrap tabular-nums")}>
                    {c.cell(r.line)}
                  </td>
                ))}
                <td className={cn(td, "pr-4 text-right whitespace-nowrap tabular-nums")}>
                  {formatBaht(r.line.monthlyAmount)}
                  {shareDivisor(r.line.shareRatio) && <p className="text-xs font-normal text-ink-muted">÷ {shareDivisor(r.line.shareRatio)}</p>}
                </td>
              </tr>
            ))}
            {g.maintenance && (
              <tr className="border-t border-divider bg-cream/60">
                <td className={cn(td, "pl-4 text-ink-subtle tabular-nums")}>{g.rows.length + 1}</td>
                <td className={td}>
                  ค่าบำรุงรักษา <span className="text-xs text-ink-subtle">(ส่วนเพิ่มขั้นต่ำ ADSS)</span>
                </td>
                {spec.cols.map((c) => (
                  <td key={c.head} className={cn(td, "text-center text-ink-subtle")}>
                    —
                  </td>
                ))}
                <td className={cn(td, "pr-4 text-right whitespace-nowrap tabular-nums")}>{formatBaht(g.maintenance)}</td>
              </tr>
            )}
            <tr className="border-t border-border bg-cream font-semibold">
              <td className={cn(td, "pl-4")} />
              <td className={td} colSpan={span}>
                รวม {g.label}
              </td>
              <td className={cn(td, "pr-4 text-right whitespace-nowrap text-primary tabular-nums")}>{formatBaht(g.subtotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** ตารางบริการแยกประเภท (หนึ่งการ์ดต่อประเภท) + แถบรวมค่าบริการทั้งสิ้นของฉบับ/ระยะที่เลือก */
export function ServiceTables({
  groups,
  total,
  title,
  assign,
  bwPorts,
  bwTargets,
  bwRouteNames,
  contract,
}: {
  groups: ServiceGroup[];
  total: string;
  title: string;
  /** lineItemId → ข้อมูลแผงระบุเลข core (กบท. และ กบข./กดส.) */
  assign?: Record<string, CoreAssignTarget>;
  /** bandwidthRouteId → port ของสัญญานี้ที่ผูกเส้นทางนั้น */
  bwPorts?: Record<string, ContractPort[]>;
  /** bandwidthRouteId → อุปกรณ์ที่เลือกวาง port ได้ (กบท./กบข./กดส. เท่านั้น — ไม่มี = ลิงก์ไปหน้าเส้นทาง) */
  bwTargets?: Record<string, PickDevice[]>;
  /** bandwidthRouteId → ชื่อเส้นทาง (ต้นทาง → ปลายทาง) แสดงในแผงระบุ port */
  bwRouteNames?: Record<string, string>;
  contract: PortContract;
}) {
  const diff = D(total).minus(sum(groups.map((g) => g.subtotal)));
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {groups.map((g) => (
        <ServiceCard key={g.serviceType} g={g} assign={assign} bwPorts={bwPorts} bwTargets={bwTargets} bwRouteNames={bwRouteNames} contract={contract} />
      ))}
      {!diff.isZero() && <p className="px-1 text-sm text-ink-muted tabular-nums">ส่วนต่างตามสัญญา {formatBaht(diff)} บาท</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-card bg-primary px-5 py-3.5 text-white">
        <span className="text-sm">
          รวมค่าบริการทั้งสิ้น · {title} <span className="text-white/75">(ไม่รวม VAT)</span>
        </span>
        <span className="text-2xl font-bold whitespace-nowrap tabular-nums">
          {formatBaht(total)} <span className="text-xs font-normal text-white/80">บาท/เดือน</span>
        </span>
      </div>
    </div>
  );
}
