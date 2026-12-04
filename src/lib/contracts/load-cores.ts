import "server-only";
import { db } from "@/lib/db";
import { coreReservationSelect, emptyCoreCell, type CoreCell, type Holder, type LineCores } from "@/lib/fiber/load";

/** ข้อมูลที่แผง "ระบุเลข core" ในหน้าสัญญาต้องใช้ — มาจากเส้นทาง (FiberSegment) ของรายการนั้นที่เดียว */
export type CoreAssignTarget = {
  segmentId: string;
  /** ชื่อเส้นทาง "ต้นทาง → ปลายทาง" ตามที่บันทึกในช่วงสาย */
  route: string;
  line: LineCores;
  cells: CoreCell[];
};

/**
 * โหลดตาราง core ของเส้นทางที่รายการบริการเหล่านี้ใช้ (เฉพาะรายการที่มีแถว core ในเส้นทาง)
 * คืน map lineItemId → เป้าหมายสำหรับแผงระบุเลข core
 */
export async function loadCoreAssignTargets(lineItemIds: string[]): Promise<Record<string, CoreAssignTarget>> {
  if (!lineItemIds.length) return {};
  const owned = await db.coreAssignment.findMany({
    where: { serviceLineItemId: { in: lineItemIds } },
    select: { segmentId: true },
    distinct: ["segmentId"],
  });
  if (!owned.length) return {};

  const segments = await db.fiberSegment.findMany({
    where: { id: { in: owned.map((o) => o.segmentId) } },
    select: {
      id: true,
      nodeA: true,
      nodeB: true,
      totalCores: true,
      coreAssignments: {
        orderBy: { coreNumber: "asc" },
        select: {
          id: true,
          coreNumber: true,
          status: true,
          reservation: coreReservationSelect,
          statusReason: true,
          usedBy: true,
          usedSince: true,
          serviceLineItem: {
            select: {
              id: true,
              serviceType: true,
              phase: { select: { revision: { select: { contract: { select: { id: true, contractNo: true, customer: { select: { companyName: true } } } } } } } },
            },
          },
        },
      },
    },
  });

  const wanted = new Set(lineItemIds);
  const out: Record<string, CoreAssignTarget> = {};
  for (const s of segments) {
    const cells = new Map<number, CoreCell>();
    const lines = new Map<string, LineCores>();
    for (const a of s.coreAssignments) {
      const li = a.serviceLineItem;
      const k = li?.phase.revision.contract;
      const holder: Holder | null = li && k ? { lineItemId: li.id, contractId: k.id, contractNo: k.contractNo, companyName: k.customer.companyName } : null;
      if (li && holder && wanted.has(li.id)) {
        const line = lines.get(li.id) ?? { ...holder, serviceType: li.serviceType, numbers: [], pending: 0 };
        if (a.coreNumber == null) line.pending++;
        else line.numbers.push(a.coreNumber);
        lines.set(li.id, line);
      }
      if (a.coreNumber != null) cells.set(a.coreNumber, { number: a.coreNumber, id: a.id, status: a.status, holder, lastLoss: null, statusReason: a.statusReason, usedBy: a.usedBy, usedSince: a.usedSince, statusAt: null, statusBy: null, reservation: a.reservation });
    }
    // core ที่ไม่มีแถวในฐานข้อมูล (ข้อมูลไม่ครบ) แสดงเป็นว่าง — แบบเดียวกับหน้าเส้นทาง
    const grid = Array.from({ length: s.totalCores }, (_, i) => cells.get(i + 1) ?? emptyCoreCell(i + 1));
    for (const line of lines.values()) {
      out[line.lineItemId] = { segmentId: s.id, route: `${s.nodeA} → ${s.nodeB}`, line: { ...line, numbers: line.numbers.sort((a, b) => a - b) }, cells: grid };
    }
  }
  return out;
}
