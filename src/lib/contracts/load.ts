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
      region: true,
      revisions: {
        orderBy: { revisionNo: "desc" },
        take: 1,
        include: {
          phases: {
            include: { lineItems: { select: { serviceType: true, fiberSegment: { select: { region: true } } } } },
          },
        },
      },
      ductBookings: { select: { subDuct: { select: { mainDuct: { select: { route: { select: { region: true } } } } } } } },
    },
  });

  const items = rows.map((k): ContractListItem => {
    const rev = k.revisions[0];
    const regions = new Map<string, RegionRef>();
    const services = new Set<ServiceType>();
    if (k.region) regions.set(k.region.code, regionRef(k.region));
    for (const p of rev?.phases ?? [])
      for (const li of p.lineItems) {
        services.add(li.serviceType);
        if (li.fiberSegment?.region) regions.set(li.fiberSegment.region.code, regionRef(li.fiberSegment.region));
      }
    for (const b of k.ductBookings) {
      const r = b.subDuct.mainDuct.route.region;
      if (r) regions.set(r.code, regionRef(r));
    }
    const endDate = k.endDate ? fromDbDate(k.endDate) : null;
    return {
      id: k.id,
      contractNo: k.contractNo,
      customerId: k.customer.id,
      companyName: k.customer.companyName,
      status: k.status,
      ...displayStatus(k.status, endDate, today),
      startDate: k.startDate ? fromDbDate(k.startDate) : null,
      endDate,
      revisionNo: rev?.revisionNo ?? 0,
      serviceTypes: [...services].sort((a, b) => SERVICE_ORDER[a] - SERVICE_ORDER[b]),
      regions: [...regions.values()].sort((a, b) => a.index - b.index),
      monthlyTotal: rev ? currentMonthly(rev.phases, today) : null,
    };
  });

  return { items: filterContracts(sortContracts(items), query), total: items.length };
}
