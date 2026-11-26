import Link from "next/link";
import type { Renter } from "@/lib/ducts/load";

/** ผู้เช่าท่อย่อยของจุดนี้ — ท่อย่อยไม่มีเลขให้ระบุ บอกแค่ว่าใครเช่ากี่ท่อย่อย */
export function RentersList({ renters }: { renters: Renter[] }) {
  if (!renters.length) return <p className="text-sm text-ink-muted">ยังไม่มีผู้เช่า</p>;
  return (
    <ul className="divide-y divide-divider rounded-xl border border-border">
      {renters.map((p) => (
        <li key={`${p.contractId}|${p.customerName}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 text-sm">
          <Link href={`/customers/${p.customerId}`} className="min-w-0 flex-1 font-medium break-words text-primary underline-offset-2 hover:underline">
            {p.customerName}
          </Link>
          {p.contractNo && p.contractId && (
            <Link href={`/contracts/${p.contractId}`} className="font-semibold text-primary underline-offset-2 hover:underline">
              {p.contractNo}
            </Link>
          )}
          <span className="tabular-nums">{p.count} ท่อย่อย</span>
        </li>
      ))}
    </ul>
  );
}
