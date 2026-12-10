import "server-only";
import type { RevisionType } from "@/generated/prisma/enums";
import type { RevisionInput } from "@/lib/billing";
import { phasesToDraft } from "@/lib/contracts/draft";
import { getContract } from "@/lib/contracts/load-detail";
import type { PhaseDraft } from "@/lib/contracts/validate";
import { db } from "@/lib/db";

/** สัญญาให้เลือกในใบเสนอ (ฉบับแก้ไข) — ไม่รวมสัญญาที่ยกเลิกแล้ว */
export type ContractChoice = { id: string; contractNo: string; customerId: string };

export async function loadContractChoices(): Promise<ContractChoice[]> {
  return db.contract.findMany({ where: { status: { not: "CANCELLED" } }, orderBy: { contractNo: "asc" }, select: { id: true, contractNo: true, customerId: true } });
}

/** ข้อมูลของสัญญาเดิมที่ใบเสนอใช้อ้างอิง: เลขครั้งถัดไป, ตารางค่าบริการเดิม (คำนวณหลักประกัน), ระยะที่มีผลปัจจุบัน (ดึงมาเริ่มต้น) */
export type BaseContractInfo = {
  id: string;
  contractNo: string;
  customerId: string;
  endDate: string | null;
  guaranteeAmount: string | null;
  /** ครั้งล่าสุดของสัญญา (ต้นฉบับ = 0) — ฉบับใหม่ = +1 นับต่อเนื่องข้ามข้อตกลง/เอกสารแนบท้าย */
  latestRevisionNo: number;
  /** ชื่อเอกสารฉบับล่าสุดแบบอ่านได้ เช่น "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ 4" / "สัญญาต้นฉบับ" */
  latestLabel: string;
  /** ประเภทฉบับล่าสุด — ถ้าเป็นเอกสารแนบท้าย ฉบับต่อไปต้องเป็นเอกสารแนบท้ายต่อ */
  latestRevisionType: RevisionType;
  nextRevisionNo: number;
  revisions: RevisionInput[];
  /** ระยะที่มีผลวันนี้ของฉบับล่าสุด (หมดแล้ว/ยังไม่เริ่ม → ระยะที่ใกล้ที่สุด) */
  current: { label: string; phase: PhaseDraft } | null;
};

const SHORT_TYPE = { ORIGINAL: "สัญญาต้นฉบับ", AMENDMENT: "ข้อตกลงแก้ไขเพิ่มเติม", ATTACHMENT_CHANGE: "เอกสารแนบท้ายสัญญา" } as const;
const docLabel = (type: keyof typeof SHORT_TYPE, no: number) => (type === "ORIGINAL" ? SHORT_TYPE.ORIGINAL : `${SHORT_TYPE[type]} ครั้งที่ ${no}`);

const todayBkk = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

export async function loadBaseContract(id: string): Promise<BaseContractInfo | null> {
  const k = await getContract(id);
  if (!k || !k.revisions.length) return null;
  const latest = k.revisions[0];
  const today = todayBkk();
  const phases = [...latest.phases].sort((a, b) => a.phaseNo - b.phaseNo);
  const cur = phases.find((p) => p.effectiveStart && p.effectiveEnd && p.effectiveStart <= today && today <= p.effectiveEnd) ?? phases.filter((p) => p.effectiveStart && p.effectiveStart <= today).at(-1) ?? phases[0];
  const draft = cur ? phasesToDraft({ ...latest, phases: [cur] })[0] : null;
  return {
    id: k.id,
    contractNo: k.contractNo,
    customerId: k.customer.id,
    endDate: k.endDate,
    guaranteeAmount: k.guaranteeAmount,
    latestRevisionNo: latest.revisionNo,
    latestRevisionType: latest.revisionType,
    latestLabel: docLabel(latest.revisionType, latest.revisionNo),
    nextRevisionNo: latest.revisionNo + 1,
    revisions: [...k.revisions]
      .sort((a, b) => a.revisionNo - b.revisionNo)
      .map((r) => ({ revisionNo: r.revisionNo, phases: r.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: p.effectiveStart, effectiveEnd: p.effectiveEnd, monthlyTotal: p.monthlyTotal })) })),
    current: cur && draft ? { label: phases.length > 1 ? `ระยะที่ ${cur.phaseNo} ของ${docLabel(latest.revisionType, latest.revisionNo)}` : docLabel(latest.revisionType, latest.revisionNo), phase: draft } : null,
  };
}
