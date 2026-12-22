import "server-only";
import { db } from "@/lib/db";

/** บริษัท/สัญญาที่รายการประวัติเกี่ยวข้อง (ถ้ามี) — ใช้ขึ้นท้ายแถวประวัติให้รู้ว่าเป็นของใคร */
export type Owner = { company?: string; contractNo?: string };
type Audit = { entity: string; entityId: string; oldValue: unknown; newValue: unknown };

const CONTRACT = { contractNo: true, customer: { select: { companyName: true } } } as const;
type ContractRef = { contractNo: string; customer: { companyName: string } } | null;
const own = (contract?: ContractRef, company?: string | null): Owner => ({
  company: contract?.customer.companyName ?? company ?? undefined,
  contractNo: contract?.contractNo,
});
const REV_CONTRACT = { select: { contract: { select: CONTRACT } } } as const;
const PHASE_CONTRACT = { select: { revision: REV_CONTRACT } } as const;
const LINE_CONTRACT = { select: { phase: PHASE_CONTRACT } } as const;
const snap = (a: Audit) => (typeof a.newValue === "object" && a.newValue !== null ? a.newValue : a.oldValue) as Record<string, unknown> | null;

/** key = `${entity}:${entityId}` → ของบริษัท/สัญญาใด (หาจากข้อมูลปัจจุบัน ถ้าถูกลบแล้วใช้ id ในบันทึกประวัติ) */
export async function loadOwners(audits: Audit[]): Promise<Map<string, Owner>> {
  const ids = (entity: string) => [...new Set(audits.filter((a) => a.entity === entity).map((a) => a.entityId))];
  const where = (entity: string) => ({ where: { id: { in: ids(entity) } } });
  const [contracts, revs, phases, lines, cores, ress, ports, ducts, docs, custs] = await Promise.all([
    db.contract.findMany({ ...where("Contract"), select: { id: true, ...CONTRACT } }),
    db.contractRevision.findMany({ ...where("ContractRevision"), select: { id: true, contract: { select: CONTRACT } } }),
    db.revisionPhase.findMany({ ...where("RevisionPhase"), select: { id: true, revision: REV_CONTRACT } }),
    db.serviceLineItem.findMany({ ...where("ServiceLineItem"), select: { id: true, phase: PHASE_CONTRACT } }),
    db.coreAssignment.findMany({
      ...where("CoreAssignment"),
      select: { id: true, serviceLineItem: LINE_CONTRACT, reservation: { select: { contract: { select: CONTRACT }, customer: { select: { companyName: true } } } } },
    }),
    db.reservation.findMany({ ...where("Reservation"), select: { id: true, contract: { select: CONTRACT }, customer: { select: { companyName: true } } } }),
    db.bandwidthPort.findMany({ ...where("BandwidthPort"), select: { id: true, contract: { select: CONTRACT }, ownerCustomer: { select: { companyName: true } } } }),
    db.ductBooking.findMany({ ...where("DuctBooking"), select: { id: true, contract: { select: CONTRACT }, customer: { select: { companyName: true } } } }),
    db.document.findMany({ ...where("Document"), select: { id: true, contract: { select: CONTRACT }, customer: { select: { companyName: true } }, revision: REV_CONTRACT } }),
    db.customer.findMany({ ...where("Customer"), select: { id: true, companyName: true } }),
  ]);
  const m = new Map<string, Owner>();
  const set = (entity: string, id: string, o: Owner) => m.set(`${entity}:${id}`, o);
  for (const r of contracts) set("Contract", r.id, own(r));
  for (const r of revs) set("ContractRevision", r.id, own(r.contract));
  for (const r of phases) set("RevisionPhase", r.id, own(r.revision.contract));
  for (const r of lines) set("ServiceLineItem", r.id, own(r.phase.revision.contract));
  for (const r of cores) set("CoreAssignment", r.id, r.serviceLineItem ? own(r.serviceLineItem.phase.revision.contract) : own(r.reservation?.contract, r.reservation?.customer?.companyName));
  for (const r of ress) set("Reservation", r.id, own(r.contract, r.customer?.companyName));
  for (const r of ports) set("BandwidthPort", r.id, own(r.contract, r.ownerCustomer?.companyName));
  for (const r of ducts) set("DuctBooking", r.id, own(r.contract, r.customer.companyName));
  for (const r of docs) set("Document", r.id, own(r.contract ?? r.revision?.contract, r.customer?.companyName));
  for (const r of custs) set("Customer", r.id, { company: r.companyName });

  // ที่ถูกลบแล้วหาไม่เจอ → ลองจาก id ที่เก็บในบันทึกประวัติ (customerId / contractId)
  const lost = audits.filter((a) => !m.has(`${a.entity}:${a.entityId}`) && ["Contract", "ContractRevision", "Reservation", "BandwidthPort", "DuctBooking", "Document", "Customer"].includes(a.entity));
  const str = (a: Audit, k: string) => (typeof snap(a)?.[k] === "string" ? (snap(a)![k] as string) : undefined);
  const custIds = [...new Set(lost.flatMap((a) => [a.entity === "Customer" ? a.entityId : str(a, "customerId"), str(a, "ownerCustomerId")]).filter((x): x is string => !!x))];
  const contractIds = [...new Set(lost.flatMap((a) => [a.entity === "Contract" ? a.entityId : str(a, "contractId")]).filter((x): x is string => !!x))];
  const [cs, ks] = await Promise.all([
    custIds.length ? db.customer.findMany({ where: { id: { in: custIds } }, select: { id: true, companyName: true } }) : [],
    contractIds.length ? db.contract.findMany({ where: { id: { in: contractIds } }, select: { id: true, ...CONTRACT } }) : [],
  ]);
  const cn = new Map(cs.map((c) => [c.id, c.companyName]));
  const kn = new Map(ks.map((k) => [k.id, k]));
  for (const a of lost) {
    const k = kn.get(a.entity === "Contract" ? a.entityId : (str(a, "contractId") ?? ""));
    const company = cn.get(a.entity === "Customer" ? a.entityId : (str(a, "customerId") ?? str(a, "ownerCustomerId") ?? ""));
    if (k || company) set(a.entity, a.entityId, own(k, company));
  }
  return m;
}
