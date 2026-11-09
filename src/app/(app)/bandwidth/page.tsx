import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";

const item = navItem("/bandwidth");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

export default function BandwidthPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <ComingSoon label={item.label} icon={item.icon} />
    </>
  );
}