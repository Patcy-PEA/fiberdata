import { Check } from "lucide-react";
import { CABLE_LABEL } from "@/lib/contracts/labels";
import { introParts } from "@/lib/connections/document";
import {
  SERVICE_COLUMNS,
  SERVICE_TITLE,
  type Column,
} from "@/lib/connections/columns";
import { fmtSheetDate } from "@/lib/quotations/billing-sheet";
import type {
  ConnectionDraft,
  ConnectionLineDraft,
} from "@/lib/connections/validate";
import { cn } from "@/lib/utils";

type Group = {
  serviceType: ConnectionLineDraft["serviceType"];
  items: { line: ConnectionLineDraft; index: number }[];
};

/** คอลัมน์ตัวเลข/รหัสจัดกึ่งกลาง (บนหน้านี้เท่านั้น) */
const CENTERED = new Set<Column["key"]>(["quantity", "distanceKm", "circuitCount", "identifiers"]);
const dash = (s: string | null | undefined) => (s?.trim() ? s.trim() : "—");

/** แผ่นเอกสารของใบที่ส่งแล้ว — อ่านอย่างเดียว ไม่มีช่องกรอก */
export function SentSheet({
  d,
  regionCode,
  groups,
  peaSignatureUrl,
  companySignatureUrl,
}: {
  d: ConnectionDraft;
  regionCode: string;
  groups: Group[];
  peaSignatureUrl: string | null;
  companySignatureUrl: string | null;
}) {
  const parts = introParts({
    regionCode,
    provinceName: d.provinceName,
    siteName: d.siteName,
    companyName: d.companyName,
    repName: d.repName,
    repPhone: d.repPhone,
    visitDate: d.visitDate || null,
  });

  return (
    <article className="mx-auto flex w-full max-w-[920px] flex-col gap-10 rounded-sm bg-card px-6 py-10 shadow-menu sm:px-14 sm:py-14">
      <header className="flex flex-col items-center gap-3 border-b border-divider pb-8 text-center">
        <h2 className="text-[22px] leading-snug font-bold text-primary">
          แบบฟอร์มยืนยันการเชื่อมต่อระบบสื่อสารของ กฟภ.
        </h2>
        <p className="text-sm text-ink-muted">
          วันที่จัดทำ{" "}
          <span className="font-medium text-primary tabular-nums">
            {d.preparedDate ? fmtSheetDate(d.preparedDate) : "—"}
          </span>
        </p>
      </header>

        <p className="text-[15px] leading-8 text-ink [text-indent:2rem]">
          {parts.map((p, i) => (
            <span key={i} className={cn(p.fill && "font-medium text-svc-sub")}>
              {p.text}
            </span>
          ))}
        </p>

      <section aria-labelledby="sheet-lines" className="flex flex-col gap-8">
        <h3 id="sheet-lines" className="text-[17px] font-semibold text-primary">
          รายการใช้บริการ
        </h3>
        {groups.map((g, gi) => (
          <ServiceBlock key={g.serviceType} no={gi + 1} group={g} />
        ))}
      </section>

      <p className="flex items-center gap-3 border-y border-divider py-4 text-[15px]">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-sm border border-pastel-green-ink text-pastel-green-ink">
          <Check className="size-3.5" aria-hidden="true" />
        </span>
        ข้าพเจ้าขอรับรองการใช้บริการดังกล่าว
      </p>

      <section aria-labelledby="sheet-sign" className="flex flex-col gap-6">
        <h3 id="sheet-sign" className="sr-only">
          ผู้ยืนยันข้อมูล
        </h3>
        <div className="grid gap-10 sm:grid-cols-2">
          <Signer
            who="ฝั่ง กฟภ."
            name={d.peaSignerName}
            position={d.peaSignerPosition}
            division={d.peaSignerDivision}
            date={d.peaSignDate}
            url={peaSignatureUrl}
          />
          <Signer
            who="ฝั่งบริษัท"
            name={d.companySignerName}
            position={d.companySignerPosition}
            division={d.companySignerDivision}
            date={d.companySignDate}
            url={companySignatureUrl}
          />
        </div>
      </section>
    </article>
  );
}

function ServiceBlock({ no, group }: { no: number; group: Group }) {
  const cols = SERVICE_COLUMNS[group.serviceType].filter(
    (c: Column) =>
      !c.optional ||
      group.items.some(
        ({ line }) =>
          !!dash(valueOf(line, c.key)) && dash(valueOf(line, c.key)) !== "—",
      ),
  );
  const cable = group.items[0]?.line.cableType;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="flex flex-wrap items-baseline gap-x-3 text-[15px] font-semibold text-primary">
        {no}. {SERVICE_TITLE[group.serviceType]}
        {cable && (
          <span className="text-sm font-normal text-ink-muted">
            {CABLE_LABEL[cable]}
          </span>
        )}
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-ink/30 text-left text-xs text-ink-muted">
              <th
                scope="col"
                className="w-10 py-2 pr-2 text-center font-medium"
              >
                ที่
              </th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className={cn("py-2 pr-3 font-medium", CENTERED.has(c.key) && "text-center")}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {group.items.map(({ line }, n) => (
              <tr key={n} className="border-b border-divider align-top">
                <td className="py-2.5 pr-2 text-center tabular-nums text-ink-muted">
                  {n + 1}
                </td>
                {cols.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "py-2.5 pr-3 tabular-nums",
                      (c.key === "quantity" ||
                        c.key === "distanceKm" ||
                        c.key === "circuitCount") &&
                        "text-center",
                    )}
                  >
                    {valueOf(line, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function valueOf(line: ConnectionLineDraft, key: Column["key"]): string {
  if (key === "cableType")
    return line.cableType ? CABLE_LABEL[line.cableType] : "—";
  return dash(line[key]);
}

function Signer({
  who,
  name,
  position,
  division,
  date,
  url,
}: {
  who: string;
  name: string;
  position: string;
  division: string;
  date: string;
  url: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 text-center">
      <p className="text-xs text-ink-muted">ลงชื่อ — ผู้ยืนยันข้อมูล {who}</p>
      <div className="flex h-20 items-end justify-center border-b border-ink/40 pb-1">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="ลายเซ็น" className="max-h-16 object-contain" />
        ) : null}
      </div>
      <p className="text-[15px] font-medium text-primary">{name.trim() ? `(${name.trim()})` : "—"}</p>
      {[position, division].filter((x) => x.trim()).map((x) => (
        <p key={x} className="text-sm text-ink-muted">
          {x.trim()}
        </p>
      ))}
      <p className="text-sm text-ink-muted tabular-nums">
        วันที่ {date ? fmtSheetDate(date) : "—"}
      </p>
    </div>
  );
}
