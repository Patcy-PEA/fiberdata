import { ChevronRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { deleteSite } from "@/app/(app)/sites/actions";
import { RegionBadge } from "@/components/customers/badges";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { StatCards } from "@/components/shell/stat-cards";
import { NavIcon } from "@/components/shell/nav-icon";
import { navItem } from "@/components/shell/nav";
import { formatDateTimeBE } from "@/lib/format";
import type { SiteListItem } from "@/lib/sites/load";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const COLS = "xl:grid xl:grid-cols-[minmax(0,2.2fr)_88px_minmax(0,1fr)_72px_64px_104px_150px_20px] xl:items-center xl:gap-6";
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** สถานที่เดียวมีเขตเดียว — เสมอกันเลือกเขตเลขน้อยกว่า */
function topRegion(items: SiteListItem[]) {
  const by = new Map<string, { region: NonNullable<SiteListItem["region"]>; count: number }>();
  for (const s of items) {
    if (!s.region) continue;
    const e = by.get(s.region.code) ?? { region: s.region, count: 0 };
    e.count += 1;
    by.set(s.region.code, e);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.region.index - b.region.index)[0];
}

function Totals({ items }: { items: SiteListItem[] }) {
  const top = topRegion(items);
  const assets = items.reduce((n, s) => n + s.assets, 0);
  const pea = items.reduce((n, s) => n + s.peaAssets, 0);
  const stats = [
    { label: "สถานที่ทั้งหมด", value: fmt(items.length), unit: "แห่ง" },
    { label: "เขตที่สถานที่เยอะที่สุด", value: top?.region.code ?? "—", unit: top ? `${fmt(top.count)} แห่ง` : "" },
    { label: "ทรัพย์สินบริษัททั้งหมด", value: fmt(assets - pea), unit: "รายการ" },
    { label: "ทรัพย์สิน กฟภ. ทั้งหมด", value: fmt(pea), unit: "รายการ" },
  ];
  return <StatCards stats={stats} />;
}

function NoAssets() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
      <span aria-hidden="true" className="size-2 rounded-full bg-brand-gold" />
      ยังไม่มี
    </span>
  );
}

export function SiteList({ items, filtered, canEdit = false }: { items: SiteListItem[]; filtered: boolean; canEdit?: boolean }) {
  if (!items.length) {
    return (
      <div className={cn(card, "px-6 py-14 text-center")}>
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-purple-tint text-primary">
          <NavIcon d={navItem("/sites").icon} size={22} />
        </div>
        <p className="mb-1 text-lg font-semibold">{filtered ? "ไม่พบสถานที่ตามตัวกรอง" : "ยังไม่มีข้อมูลสถานที่"}</p>
        <p className="text-sm text-ink-muted">{filtered ? "ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" : "สถานที่จะถูกสร้างจากรายการบริการ “สถานที่” ในสัญญา หรือเพิ่มเองด้วยปุ่ม “เพิ่มสถานที่”"}</p>
      </div>
    );
  }

  return (
    <>
      <Totals items={items} />
      <section aria-label="รายการสถานที่" className={cn(card, "overflow-hidden")}>
        <div className={`hidden border-b border-divider bg-[color-mix(in_oklch,var(--color-ink),white_95%)] px-5 py-3 text-[15px] font-medium text-ink-muted ${COLS}`}>
          <span>สถานที่</span>
          <span className="text-center">เขต</span>
          <span>จังหวัด</span>
          <span className="text-center">สัญญา</span>
          <span className="text-center">ตู้</span>
          <span className="text-center">ทรัพย์สิน</span>
          <span>แก้ไขล่าสุด</span>
          <span />
        </div>
        <ul className="divide-y divide-divider">
          {items.map((s) => (
            <li key={s.id} className="relative">
              <Link
                href={`/sites/${s.id}`}
                className={cn(
                  canEdit && "pr-14",
                  "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  COLS,
                )}
              >
                <span className="min-w-0 basis-full xl:basis-auto">
                  <span className="block font-semibold break-words text-primary">
                    {s.name}
                    {s.maybeDuplicates > 0 && (
                      <span className="ml-2 inline-flex h-5 items-center gap-1 rounded-full bg-brand-gold/15 px-2 align-middle text-xs font-medium text-primary">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-gold" />
                        อาจซ้ำ
                      </span>
                    )}
                  </span>
                </span>
                <span className="xl:text-center">{s.region ? <RegionBadge region={s.region} /> : <span className="text-sm text-ink-subtle">ไม่ระบุเขต</span>}</span>
                <span className="text-base max-xl:text-sm max-xl:text-ink-muted">{s.province ?? <span className="text-ink-subtle">—</span>}</span>
                <span className="text-sm tabular-nums xl:text-center xl:text-base">
                  {s.currentContracts}
                  <span className="text-ink-muted xl:hidden"> สัญญา</span>
                </span>
                <span className="text-sm tabular-nums xl:text-center xl:text-base">
                  {fmt(s.cabinets)}
                  <span className="text-ink-muted xl:hidden"> ตู้</span>
                </span>
                <span className="text-sm tabular-nums xl:text-center xl:text-base">
                  {s.assets ? (
                    <>
                      {s.assets}
                      <span className="text-ink-muted xl:hidden"> ทรัพย์สิน</span>
                    </>
                  ) : (
                    <NoAssets />
                  )}
                </span>
                <span className="text-sm whitespace-nowrap text-ink-muted tabular-nums">{formatDateTimeBE(s.updatedAt)}</span>
                <ChevronRight className="hidden size-4 text-ink-subtle xl:block" aria-hidden="true" />
              </Link>
              {canEdit && (
                <span className="absolute top-3 right-3 z-10 xl:top-1/2 xl:-translate-y-1/2">
                  <ConfirmDelete
                    action={deleteSite.bind(null, s.id, false)}
                    title={s.keepsHistory ? "ยืนยันซ่อนสถานที่นี้?" : "ยืนยันลบสถานที่นี้?"}
                    description={`${s.name}${s.keepsHistory ? " จะถูกซ่อนจากรายการและตัวเลือก แต่สัญญา ไฟล์ และทรัพย์สินเดิมยังเปิดดูได้เป็นประวัติ" : " จะถูกลบออกจากระบบ"} — ประวัติการลบจะถูกบันทึกไว้`}
                    confirmLabel={s.keepsHistory ? "ยืนยันซ่อน" : "ยืนยันลบ"}
                    pendingLabel={s.keepsHistory ? "กำลังซ่อน…" : "กำลังลบ…"}
                    triggerLabel={`${s.keepsHistory ? "ซ่อน" : "ลบ"}สถานที่ ${s.name}`}
                    trigger={<Trash2 className="size-4" aria-hidden="true" />}
                    triggerClassName="flex size-9 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
