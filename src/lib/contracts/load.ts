import "server-only";
import type { ServiceType } from "@/generated/prisma/enums";
import { fromDbDate } from "@/lib/billing";
import { currentMonthly, type RegionRef } from "@/lib/customers/compute";
import { db } from "@/lib/db";
import { displayStatus, filterContracts, sortContracts, type ContractListItem, type ContractQuery } from "./compute";
import { SERVICE_ORDER } from "./labels";

export type { ContractListItem, ContractQuery };

const todayIso = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);

const regionRef = (r: { code: string; office: string; sortOrder: number }): RegionRef => ({ code: r.code, office: r.office, index: r.sortOrder });

export async function listContracts(query: ContractQuery, now: Date = new Date()): Promise<{ items: ContractListItem[]; total: number }> {
  const today = todayIso(now);
  const rows = await db.contract.findMany({
    include: {
      customer: { select: { id: true, companyName: true } },
      regions: true,
      revisions: {
        orderBy: { revisionNo: "desc" },
        take: 1,
        include: {
          phases: {
            include: { lineItems: { select: { serviceType: true, fiberSegment: { select: { region: true } } } } },
          },
        },
      },
      ductBookings: { select: { route: { select: { region: true } } } },
    },
  });

  const items = rows.map((k): ContractListItem => {
    const rev = k.revisions[0];
    const regions = new Map<string, RegionRef>();
    const services = new Set<ServiceType>();
    for (const r of k.regions) regions.set(r.code, regionRef(r));
    for (const p of rev?.phases ?? [])
      for (const li of p.lineItems) {
        services.add(li.serviceType);
        if (li.fiberSegment?.region) regions.set(li.fiberSegment.region.code, regionRef(li.fiberSegment.region));
      }
    for (const b of k.ductBookings) {
      const r = b.route.region;
      if (r) regions.set(r.code, regionRef(r));
    }
    const endDate = k.endDate ? fromDbDate(k.endDate) : null;
    return {
      id: k.id,
      contractNo: k.contractNo,
      customerId: k.customer.id,
      companyName: k.customer.companyName,
      status: k.status,
      displayStatus: displayStatus(k.status),
      startDate: k.startDate ? fromDbDate(k.startDate) : null,
      endDate,
      revisionNo: rev?.revisionNo ?? 0,
      serviceTypes: [...services].sort((a, b) => SERVICE_ORDER[a] - SERVICE_ORDER[b]),
      regions: [...regions.values()].sort((a, b) => a.index - b.index),
      phaseCount: rev?.phases.length ?? 0,
      monthlyTotal: rev ? currentMonthly(rev.phases, today) : null,
    };
  });

  return { items: filterContracts(sortContracts(items), query), total: items.length };
}
