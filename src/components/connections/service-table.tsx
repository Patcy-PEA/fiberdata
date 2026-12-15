"use client";

import { Plus, Trash2, X } from "lucide-react";
import { Fragment } from "react";
import { SERVICE_TINT } from "@/components/contracts/badges";
import { PointInput } from "@/components/contracts/form/point-input";
import { CABLE_LABEL } from "@/lib/contracts/labels";
import { findSegment, pairedEnds, pairedRoutes } from "@/lib/contracts/routes";
import { findDuctRoute } from "@/lib/ducts/compute";
import type { ConnectionOptions } from "@/lib/connections/load";
import { IdentifierPicker } from "./identifier-picker";
import { SERVICE_COLUMNS, SERVICE_TITLE, type ColKey } from "@/lib/connections/columns";
import type { ConnectionLineDraft } from "@/lib/connections/validate";
import type { ServiceType } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const cell =
  "h-10 w-full rounded-md border border-transparent bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-ink-subtle hover:border-brand-purple/30 focus-visible:border-brand-purple focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:border-transparent aria-invalid:border-danger aria-invalid:bg-danger/5";
const NUMERIC: ColKey[] = ["distanceKm", "quantity", "circuitCount"];
const CABLES = ["ADSS", "FIG8", "OPGW", "SUBMARINE"] as const;

/** ตารางรายการของบริการหนึ่งประเภท — เพิ่ม/ลบแถวได้ ลบทั้งตารางได้ */
export function ServiceTable({
  serviceType,
  no,
  items,
  errors,
  readOnly,
  registry,
  onChange,
  onAdd,
  onRemove,
  onRemoveTable,
}: {
  serviceType: ServiceType;
  no: number;
  items: { line: ConnectionLineDraft; index: number }[];
  errors: Record<string, string>;
  readOnly: boolean;
  registry: Pick<ConnectionOptions, "points" | "segments" | "ductRoutes" | "devices" | "bandwidthRoutes">;
  onChange: (index: number, patch: Partial<ConnectionLineDraft>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onRemoveTable: () => void;
}) {
  // หมายเหตุอยู่แถวล่างของแต่ละรายการ (เหมือนฟอร์มสัญญา) ยกเว้นสถานที่ที่ "รายละเอียดอุปกรณ์" คือคอลัมน์หลัก
  const noteBelow = serviceType !== "SITE";
  const cols = SERVICE_COLUMNS[serviceType].filter((c) => !(noteBelow && c.key === "note"));
  const fiber = serviceType === "DARK_FIBER" || serviceType === "SUBMARINE" || serviceType === "OPGW";
  /** เปลี่ยนต้นทาง/ปลายทาง/ชนิดสาย → เติมระยะทางจากทะเบียนให้ถ้ายังว่าง */
  const change = (index: number, line: ConnectionLineDraft, patch: Partial<ConnectionLineDraft>) => {
    const next = { ...line, ...patch };
    const auto: Partial<ConnectionLineDraft> = {};
    if (!next.distanceKm.trim() && next.origin.trim() && ("origin" in patch || "destination" in patch || "cableType" in patch)) {
      const hit = fiber
        ? next.destination.trim() ? findSegment(registry.segments, serviceType, next.cableType || null, next.origin, next.destination) : null
        : serviceType === "CONDUIT" ? findDuctRoute(registry.ductRoutes, next.origin, next.destination.trim() || null) : null;
      if (hit) auto.distanceKm = hit.distanceKm;
    }
    onChange(index, { ...patch, ...auto });
  };
  const wave = serviceType === "WAVELENGTH";
  const bandwidth = serviceType === "BANDWIDTH";
  /** ปลายทางที่เชื่อมกับต้นทางนี้อยู่แล้วในทะเบียน (Fiber/Wavelength ใช้เส้นทาง Fiber, Bandwidth ใช้ทะเบียน Bandwidth) */
  const pairsOf = (line: ConnectionLineDraft): { name: string; distanceKm?: string }[] =>
    fiber || wave ? pairedEnds(registry.segments, serviceType, line.cableType || null, line.origin) : bandwidth ? pairedRoutes(registry.bandwidthRoutes, line.origin) : [];
  const suggest = (line: ConnectionLineDraft) => pairsOf(line).map((x) => ({ name: x.name, hint: x.distanceKm ? `มีในระบบ · ${x.distanceKm} กม.` : "มีในระบบ" }));
  // ความกว้างคอลัมน์เป็นสัดส่วนของพื้นที่ตาราง (ไม่บังคับความกว้างขั้นต่ำ) ให้ทั้งตารางพอดีจอ ไม่ต้องเลื่อนขวา
  const total = cols.filter((c) => c.key !== "cableType").reduce((a, c) => a + c.weight, 0);
  return (
    <section className="rounded-xl border border-divider" aria-label={SERVICE_TITLE[serviceType]}>
      <header className={cn("flex items-center gap-2 rounded-t-xl border-b px-4 py-2.5", SERVICE_TINT[serviceType].split(" ").filter((c) => !c.startsWith("hover:")).join(" "))}>
        <h3 className="text-[15px] font-semibold text-primary">{no}. {SERVICE_TITLE[serviceType]}</h3>
        {serviceType === "DARK_FIBER" && (
          <select
            aria-label="ชนิดสาย"
            disabled={readOnly}
            value={items[0]?.line.cableType ?? "ADSS"}
            onChange={(e) => items.forEach(({ index }) => onChange(index, { cableType: e.target.value as ConnectionLineDraft["cableType"] }))}
            className="h-7 rounded-md border border-black/10 bg-surface/70 px-2 text-sm font-medium text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {(["ADSS", "FIG8"] as const).map((k) => (
              <option key={k} value={k}>
                {CABLE_LABEL[k]}
              </option>
            ))}
          </select>
        )}
        <span className="rounded-full bg-surface/70 px-2 text-xs tabular-nums text-ink-muted">{items.length} รายการ</span>
        {!readOnly && (
          <button type="button" onClick={onRemoveTable} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-ink-muted outline-none hover:bg-surface/70 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring">
            <Trash2 className="size-3.5" aria-hidden="true" /> ลบตารางนี้
          </button>
        )}
      </header>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="text-left text-xs font-medium text-ink-muted">
              <th scope="col" className="w-10 px-2 py-2 text-center">ที่</th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className="px-2.5 py-2" style={{ width: c.key === "cableType" ? 116 : `calc((100% - ${cols.some((x) => x.key === "cableType") ? 116 : 0}px) * ${c.weight / total})` }}>
                  {c.label}
                </th>
              ))}
              <th scope="col" className="w-10">
                <span className="sr-only">ลบแถว</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ line, index }, n) => (
              <Fragment key={index}>
              <tr className="border-t border-divider">
                <td className="px-2 py-1 text-center text-sm tabular-nums text-ink-muted">{n + 1}</td>
                {cols.map((c) => {
                  const path = `lines.${index}.${c.key}`;
                  const err = errors[path];
                  const common = { id: path, disabled: readOnly, "aria-invalid": err ? true : undefined, "aria-label": `${c.label} แถวที่ ${n + 1}`, title: err };
                  return (
                    <td key={c.key} className="px-1 py-1">
                      {c.key === "cableType" ? (
                        <select {...common} value={line.cableType} onChange={(e) => onChange(index, { cableType: e.target.value as ConnectionLineDraft["cableType"] })} className={cell}>
                          {CABLES.map((k) => (
                            <option key={k} value={k}>
                              {CABLE_LABEL[k]}
                            </option>
                          ))}
                        </select>
                      ) : c.key === "origin" || c.key === "destination" ? (
                        <PointInput
                          id={path}
                          label={common["aria-label"]}
                          value={line[c.key]}
                          onChange={(v) => change(index, line, { [c.key]: v })}
                          points={registry.points}
                          suggested={c.key === "destination" ? suggest(line) : undefined}
                          invalid={!!err}
                          disabled={readOnly}
                          inputClassName={cell}
                        />
                      ) : (
                        <div className="flex items-center gap-0.5">
                        <input
                          {...common}
                          value={line[c.key]}
                          inputMode={NUMERIC.includes(c.key) ? "decimal" : undefined}
                          onChange={(e) => onChange(index, { [c.key]: e.target.value })}
                          className={cn(cell, NUMERIC.includes(c.key) && "text-center tabular-nums")}
                          placeholder={c.key === "identifiers" ? "เช่น 1-2" : undefined}
                        />
                        {c.key === "identifiers" && !readOnly && (
                          <IdentifierPicker line={line} segments={registry.segments} devices={registry.devices} label={`เลือก core/port ที่ว่าง แถวที่ ${n + 1}`} onPick={(p) => onChange(index, p)} />
                        )}
                        </div>
                      )}
                    </td>
                  );
                })}
                <td className="px-1 text-center">
                  {!readOnly && (
                    <button type="button" aria-label={`ลบแถวที่ ${n + 1}`} onClick={() => onRemove(index)} className="inline-flex size-8 items-center justify-center rounded-md text-ink-subtle outline-none hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring">
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </td>
              </tr>
              {line.origin.trim() && !line.destination.trim() && (() => {
                const pairs = pairsOf(line);
                if (pairs.length === 0) return null;
                return (
                  <tr>
                    <td />
                    <td colSpan={cols.length + 1} className="px-1 pb-2">
                      <div role="group" aria-label={`ปลายทางที่มีในระบบ แถวที่ ${n + 1}`} className="overflow-hidden rounded-control border border-input bg-surface">
                        <p className="flex items-center gap-3 border-b border-divider bg-brand-purple-soft/50 px-3 py-1.5 text-xs font-medium text-ink-muted">
                          <span className="min-w-0 flex-1">ปลายทาง</span>
                          <span className="shrink-0">{bandwidth ? "" : "ระยะทาง"}</span>
                        </p>
                        <ul className="divide-y divide-divider">
                          {pairs.slice(0, 5).map((x) => (
                            <li key={x.name}>
                              <button
                                type="button"
                                onClick={() => change(index, line, { destination: x.name })}
                                className="flex min-h-9 w-full items-center gap-3 px-3 text-left text-sm text-ink outline-none hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                              >
                                <span className="min-w-0 flex-1 truncate" title={x.name}>{x.name}</span>
                                {x.distanceKm && <span className="shrink-0 whitespace-nowrap tabular-nums text-ink-muted">{Number(x.distanceKm)} km</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                        {pairs.length > 5 && <p className="border-t border-divider px-3 py-1.5 text-xs text-ink-muted">และอีก {pairs.length - 5} เส้นทาง · พิมพ์ในช่องปลายทางเพื่อค้นหา</p>}
                      </div>
                    </td>
                  </tr>
                );
              })()}
              {noteBelow && (
                <tr>
                  <td />
                  <td colSpan={cols.length + 1} className="px-1 pb-2">
                    <input
                      id={`lines.${index}.note`}
                      disabled={readOnly}
                      aria-label={`หมายเหตุ แถวที่ ${n + 1}`}
                      aria-invalid={errors[`lines.${index}.note`] ? true : undefined}
                      value={line.note}
                      onChange={(e) => onChange(index, { note: e.target.value })}
                      placeholder="หมายเหตุ (ถ้ามี)"
                      className={cn(cell, "h-9 text-[13px]")}
                    />
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="border-t border-divider px-3 py-2">
          <button type="button" onClick={onAdd} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring">
            <Plus className="size-4" aria-hidden="true" /> เพิ่มรายการ
          </button>
        </div>
      )}
    </section>
  );
}
