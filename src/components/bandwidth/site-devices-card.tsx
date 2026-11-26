import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { SiteDevice } from "@/lib/bandwidth/load";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import { PortBar } from "./port-tone";

/** อุปกรณ์ Bandwidth (Router / Access Switch) ในสถานที่ — ลิงก์ไปหน้า /bandwidth/[id] */
export function SiteDevicesCard({ devices }: { devices: SiteDevice[] }) {
  return (
    <section aria-labelledby="bw-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="border-b border-divider px-5 py-4">
        <h2 id="bw-title" className="text-lg font-semibold">
          อุปกรณ์ Bandwidth
        </h2>
        <p className="text-sm text-ink-muted">{devices.length ? `${devices.length} ตัว · Router / Access Switch` : "ยังไม่มีอุปกรณ์ — เพิ่มได้ที่หน้า Bandwidth"}</p>
      </div>
      {devices.length > 0 && (
        <ul className="divide-y divide-divider">
          {devices.map((d) => (
            <li key={d.id}>
              <Link
                href={`/bandwidth/devices/${d.id}`}
                className="flex items-center gap-3 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-semibold break-words text-primary">{d.name}</p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {DEVICE_KIND_LABEL[d.kind]} · ใช้ {d.counts.total - d.counts.free - d.counts.reserved}/{d.counts.total} port
                  </p>
                  <PortBar counts={d.counts} />
                </div>
                <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
