import "server-only";
import type { RevisionType } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth";
import { D, sum } from "@/lib/billing";
import { db } from "@/lib/db";
import { REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { loadBaseContract } from "./base-contract";
import type { SheetInput } from "./billing-sheet";
import { loadQuotation } from "./load";

export type SheetPageData = {
  quotationId: string;
  companyName: string;
  contractNo: string | null;
  revisionType: RevisionType;
  letterNo: string | null;
  /** ชื่อเอกสารที่จัดทำ เช่น "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ 3 ของสัญญา บ.15/2569" / "สัญญาใหม่" */
  docLabel: string;
  /** ฉบับล่าสุดของสัญญาเดิมที่ใช้เป็นอัตราเดิม เช่น "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ 2" (เฉพาะแก้ไข/แนบท้าย) */
  baseLatestLabel: string | null;
  /** billingStart = ค่าที่เก็บไว้ (YYYY-MM); paidFrom/paidTo = ช่วงค่าบริการเดิมที่ชำระไว้ (YYYY-MM-DD) หรือ null */
  input: SheetInput;
  canEdit: boolean;
};

const ym = (d: Date | null) => (d ? d.toISOString().slice(0, 7) : null);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** ข้อมูลเข้าของตารางคำนวณค่าบริการ — ดึงจากใบเสนอ + สัญญาเดิมทุกครั้ง (ไม่เก็บซ้ำ) */
export async function loadSheetData(id: string): Promise<SheetPageData | null> {
  const [q, user, stored] = await Promise.all([
    loadQuotation(id),
    getCurrentUser(),
    db.quotation.findUnique({ where: { id }, select: { createdAt: true, billingStartMonth: true, paidFromDate: true, paidToDate: true, paidMonthlyFee: true } }),
  ]);
  if (!q || !stored) return null;

  const isNew = q.revisionType === "ORIGINAL";
  const base = !isNew && q.baseContractId ? await loadBaseContract(q.baseContractId) : null;

  // "ฉบับก่อนหน้า" = เฉพาะฉบับที่ทำก่อนใบเสนอนี้ (ถ้าทำฉบับนี้ไปแล้ว ต้องไม่นับตัวมันเอง) — ใช้เกณฑ์เดียวกับรายการใบเสนอ
  let baseRevisions = base?.revisions ?? null;
  let no = 0;
  if (base) {
    const created = await db.contractRevision.findMany({ where: { contractId: base.id }, select: { revisionNo: true, createdAt: true } });
    const before = created.filter((r) => r.createdAt <= stored.createdAt).map((r) => r.revisionNo);
    no = before.length ? Math.max(...before) + 1 : 1;
    baseRevisions = base.revisions.filter((r) => r.revisionNo < no);
  }

  const lastNo = baseRevisions?.length ? Math.max(...baseRevisions.map((r) => r.revisionNo)) : null;
  const baseLatestLabel = !base || lastNo == null ? null : lastNo === 0 ? "สัญญาต้นฉบับ" : lastNo === base.latestRevisionNo ? base.latestLabel : `ครั้งที่ ${lastNo}`;
  const contractNo = isNew ? q.contractNo : q.baseContractNo;
  const docLabel = isNew ? "สัญญาใหม่" : `${REVISION_TYPE_LABEL[q.revisionType]} ครั้งที่ ${no} ของสัญญา ${contractNo ?? "—"}`;

  const input: SheetInput = {
    revisionType: q.revisionType,
    phases: q.phases.map((p) => {
      const byService: Record<string, string> = {};
      for (const l of p.lines) byService[l.serviceType] = sum([byService[l.serviceType] ?? 0, l.monthlyAmount]).toFixed(2);
      const rates: Record<string, string[]> = {};
      for (const l of p.lines) if (l.rate != null) (rates[l.serviceType] ??= []).push(D(l.rate).toFixed(2));
      return { start: p.effectiveStart, end: p.effectiveEnd, monthlyTotal: D(p.monthlyTotal).toFixed(2), byService, rates };
    }),
    fallbackEnd: isNew ? q.contractEnd : (base?.endDate ?? null),
    baseRevisions,
    billingStart: ym(stored.billingStartMonth),
    paidFrom: iso(stored.paidFromDate),
    paidTo: iso(stored.paidToDate),
    paidMonthly: stored.paidMonthlyFee ? D(stored.paidMonthlyFee).toFixed(2) : null,
  };

  return {
    quotationId: q.id,
    companyName: q.companyName,
    contractNo,
    revisionType: q.revisionType,
    letterNo: q.letterNo,
    docLabel,
    baseLatestLabel,
    input,
    canEdit: user.role === "KBT",
  };
}
