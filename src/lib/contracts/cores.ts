/**
 * วางแผนสถานะ core เมื่อบันทึกสัญญา/การแก้ไขสัญญา (REQUIREMENTS §3 CoreAssignment) — pure function
 *
 * ใช้กับ "ระยะที่มีผล" ของ revision ใหม่เท่านั้น (ระยะที่ครอบวันนี้ / ระยะแรกถ้ายังไม่เริ่ม / ระยะสุดท้ายถ้าเลยแล้ว)
 * ต่อ 1 ช่วงสาย:
 *  1. core เดิมของสัญญานี้ (ผูกกับรายการของ revision ก่อน) ย้ายมาผูกรายการใหม่ — เลขตรงก่อน แล้วค่อยที่เหลือ
 *  2. เลข core ที่สัญญาระบุแต่ยังไม่ใช่ของสัญญานี้ → จอง core ว่าง (FREE) เลขนั้นเป็น "ใช้งาน"
 *  3. ยังขาดจำนวน → สร้าง "รอระบุ" (PENDING ไม่มีเลข) ให้ กบข./กดส. ระบุเลขจริงภายหลัง
 *  4. core เดิมที่ไม่ได้ใช้ต่อ (ลดจำนวน/เลิกเส้นทาง) → คืน: มีเลข = กลับเป็นว่าง, รอระบุ = ลบทิ้ง
 */

export type ExistingCore = { id: string; segmentId: string; coreNumber: number | null; status: string };

export type CoreNeed = {
  /** ใช้ผูกกลับกับรายการที่สร้างจริง */
  key: string;
  segmentId: string;
  cores: number;
  coreNumbers: number[];
};

export type CorePlan = {
  relink: { id: string; key: string }[];
  claim: { segmentId: string; coreNumber: number; key: string }[];
  createPending: { segmentId: string; key: string; count: number }[];
  /** core มีเลข → คืนเป็นว่าง */
  release: string[];
  /** core รอระบุ (ไม่มีเลข) → ลบ */
  remove: string[];
};

export function planCores(existing: ExistingCore[], needs: CoreNeed[]): CorePlan {
  const plan: CorePlan = { relink: [], claim: [], createPending: [], release: [], remove: [] };
  const pool = new Map<string, ExistingCore[]>();
  for (const c of existing) pool.set(c.segmentId, [...(pool.get(c.segmentId) ?? []), c]);

  // รอบแรก: เลขตรงกัน (ทุกรายการ) — กันรายการแรกแย่ง core ที่รายการหลังระบุเลขไว้
  const remaining = new Map<string, number>();
  const unmatchedNumbers = new Map<string, number[]>();
  for (const n of needs) {
    const free = pool.get(n.segmentId) ?? [];
    let left = n.cores;
    const missing: number[] = [];
    for (const no of n.coreNumbers) {
      if (left <= 0) break;
      const i = free.findIndex((c) => c.coreNumber === no);
      if (i >= 0) {
        plan.relink.push({ id: free[i].id, key: n.key });
        free.splice(i, 1);
      } else missing.push(no);
      left--;
    }
    remaining.set(n.key, left);
    unmatchedNumbers.set(n.key, missing);
  }

  // รอบสอง: เลขที่ระบุแต่ยังไม่ใช่ของสัญญานี้ → จอง core ว่าง; จำนวนที่เหลือใช้ core เดิม (มีเลขก่อน) แล้วค่อยสร้างรอระบุ
  for (const n of needs) {
    for (const no of unmatchedNumbers.get(n.key)!) plan.claim.push({ segmentId: n.segmentId, coreNumber: no, key: n.key });
    let left = remaining.get(n.key)!;
    const free = pool.get(n.segmentId) ?? [];
    free.sort((a, b) => (a.coreNumber == null ? 1 : 0) - (b.coreNumber == null ? 1 : 0));
    while (left > 0 && free.length) {
      plan.relink.push({ id: free.shift()!.id, key: n.key });
      left--;
    }
    if (left > 0) plan.createPending.push({ segmentId: n.segmentId, key: n.key, count: left });
  }

  for (const rest of pool.values())
    for (const c of rest) (c.coreNumber == null ? plan.remove : plan.release).push(c.id);
  return plan;
}

/** ระยะที่มีผล ณ วันนี้: ครอบวันนี้ / ระยะแรกถ้ายังไม่เริ่ม / ระยะสุดท้ายถ้าเลยแล้ว */
export function effectivePhaseIndex(phases: { effectiveStart: string; effectiveEnd: string }[], today: string): number {
  if (!phases.length) return -1;
  const hit = phases.findIndex((p) => p.effectiveStart <= today && today <= p.effectiveEnd);
  if (hit >= 0) return hit;
  return today < phases[0].effectiveStart ? 0 : phases.length - 1;
}
