"use client";

import { ArrowLeftRight } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { pairRoutePorts, unpairRoutePort, type FormState } from "@/app/(app)/bandwidth/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { pairPortText, type PairPort, type RoutePairs } from "@/lib/bandwidth/pairs";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { cn } from "@/lib/utils";
import { PairPortSheet } from "./pair-port-sheet";

const card = "rounded-card border border-border bg-card shadow-card";

/**
 * วงจรของเส้นทาง = คู่ port ต้นทาง ↔ ปลายทาง; port ที่ยังไม่มีคู่แสดงเตือน "ยังไม่ครบคู่"
 * port ที่ยังไม่มีคู่มีปุ่ม "เลือก port …ให้คู่กัน" (แผงเลือก port อีกปลาย บันทึก + จับคู่ทันที); ฟอร์มด้านล่างจับคู่ port ที่กำหนดไว้แล้วทั้งสองปลาย
 */
export function RoutePairsCard({
  routeId,
  data,
  circuits,
  canEdit,
  devicesA,
  devicesZ,
  endA,
  endZ,
  sites,
}: {
  routeId: string;
  data: RoutePairs;
  /** จำนวนวงจรตามสัญญา */
  circuits: number;
  canEdit: boolean;
  /** อุปกรณ์ที่ต้นทาง/ปลายทาง — ใช้เลือก port คู่ของอีกปลาย */
  devicesA: PickDevice[];
  devicesZ: PickDevice[];
  /** ชื่อปลาย + สถานที่ที่ผูก (null = ยังไม่ผูก → แผงให้เลือกสถานที่) */
  endA: { name: string; siteId: string | null };
  endZ: { name: string; siteId: string | null };
  sites: { id: string; name: string }[];
}) {
  const { pairs, openA, openZ } = data;
  // port ที่กำลังเลือกคู่ให้ (กด "เลือก port …ให้คู่กัน") → แผงเลือก port ที่อุปกรณ์ของอีกปลาย บันทึกแล้วจับคู่ทันที
  const [pairFor, setPairFor] = useState<{ port: PairPort; side: "ต้นทาง" | "ปลายทาง" } | null>(null);
  const [state, formAction, pending] = useActionState<FormState, FormData>(pairRoutePorts.bind(null, routeId), {});
  const [a, setA] = useState("");
  const [z, setZ] = useState("");
  const [unpairing, startUnpair] = useTransition();
  const [unpairMsg, setUnpairMsg] = useState<string>();
  const e = state.errors ?? {};
  if (!pairs.length && !openA.length && !openZ.length) return null;
  const canPair = canEdit && openA.length > 0 && openZ.length > 0;
  const aValue = openA.some((p) => p.id === a) ? a : (openA[0]?.id ?? "");
  const zValue = openZ.some((p) => p.id === z) ? z : (openZ[0]?.id ?? "");

  return (
    <section aria-labelledby="pairs-title" className={cn(card, "px-5 py-5 sm:px-6")}>
      <h2 id="pairs-title" className="text-lg font-semibold">
        วงจร (คู่ port ต้นทาง ↔ ปลายทาง)
      </h2>
      <p className="mb-4 text-sm text-ink-muted tabular-nums">
        จับคู่แล้ว <span className="font-semibold text-ink">{pairs.length}</span>
        {circuits > 0 && ` จาก ${circuits} วงจรตามสัญญา`}
        {(openA.length > 0 || openZ.length > 0) && ` · ยังไม่ครบคู่ ${openA.length + openZ.length} port`}
      </p>

      {pairs.length > 0 && (
        <ol className="mb-4 divide-y divide-divider overflow-hidden rounded-control border border-border">
          {pairs.map((p, i) => (
            <li key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-sm">
              <span className="shrink-0 font-semibold text-primary">วงจร {i + 1}</span>
              <span className="min-w-0 flex-1 basis-64 break-words">
                <span className="text-ink-muted">ต้นทาง</span> {pairPortText(p.a)} <ArrowLeftRight className="mx-1 inline size-4 text-ink-subtle" aria-label="ต่อกับ" /> <span className="text-ink-muted">ปลายทาง</span> {pairPortText(p.z)}
                {(p.a.contractNo ?? p.z.contractNo) && <span className="block text-ink-muted">สัญญา {p.a.contractNo ?? p.z.contractNo}</span>}
              </span>
              {canEdit && (
                <button
                  type="button"
                  disabled={unpairing}
                  onClick={() =>
                    startUnpair(async () => {
                      const r = await unpairRoutePort(routeId, p.a.id);
                      setUnpairMsg(r.message);
                    })
                  }
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  แยกคู่
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <FormMessage message={unpairMsg} />

      {(openA.length > 0 || openZ.length > 0) && (
        <div className="mb-4 rounded-control border border-brand-gold/50 bg-brand-gold/10 px-4 py-3 text-sm">
          <p className="font-semibold">ยังไม่ครบคู่</p>
          <ul className="divide-y divide-brand-gold/25">
            {[...openA.map((port) => ({ port, side: "ต้นทาง" as const })), ...openZ.map((port) => ({ port, side: "ปลายทาง" as const }))].map(({ port, side }) => {
              const other = side === "ต้นทาง" ? "ปลายทาง" : "ต้นทาง";
              return (
                <li key={port.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                  <span className="min-w-0 flex-1 basis-56 break-words">
                    <span className="text-ink-muted">{side}</span> {pairPortText(port)}
                  </span>
                  {canEdit && (
                    <button type="button" onClick={() => setPairFor({ port, side })} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      เลือก port {other}ให้คู่กัน
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {canPair && (
        <form action={formAction} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
            <Field id="a" label="port ต้นทาง" error={e.a}>
              <FormSelect {...fieldProps("a", e.a)} value={aValue} onChange={(x) => setA(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                {openA.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pairPortText(p)}
                  </option>
                ))}
              </FormSelect>
            </Field>
            <ArrowLeftRight className="mx-auto mb-3 hidden size-5 text-ink-subtle sm:block" aria-hidden="true" />
            <Field id="z" label="port ปลายทาง" error={e.z}>
              <FormSelect {...fieldProps("z", e.z)} value={zValue} onChange={(x) => setZ(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                {openZ.map((p) => (
                  <option key={p.id} value={p.id}>
                    {pairPortText(p)}
                  </option>
                ))}
              </FormSelect>
            </Field>
          </div>
          <FormMessage message={state.message} />
          <div>
            <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
              {pending ? "กำลังบันทึก…" : "จับคู่เป็นวงจร"}
            </button>
          </div>
        </form>
      )}
      {pairFor && (
        <PairPortSheet
          key={pairFor.port.id}
          routeId={routeId}
          port={pairFor.port}
          side={pairFor.side}
          devices={pairFor.side === "ต้นทาง" ? devicesZ : devicesA}
          otherEnd={pairFor.side === "ต้นทาง" ? endZ : endA}
          sites={sites}
          onClose={() => setPairFor(null)}
        />
      )}
    </section>
  );
}
