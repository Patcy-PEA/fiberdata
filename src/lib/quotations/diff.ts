import { D } from "@/lib/billing";

/** รายการบริการแบบย่อสำหรับเทียบ "เดิม → ใหม่" */
export type DiffLine = { serviceType: string; origin: string; destination: string; quantity: string; amount: string };

export type ServiceDiff = {
  added: DiffLine[];
  removed: DiffLine[];
  changed: { before: DiffLine; after: DiffLine }[];
  unchanged: number;
  beforeTotal: string;
  afterTotal: string;
  delta: string;
};

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const keyOf = (l: DiffLine) => `${l.serviceType}|${norm(l.origin)}|${norm(l.destination)}`;
const sum = (ls: DiffLine[]) => ls.reduce((t, l) => t.plus(D(l.amount || 0)), D(0));

/** จับคู่รายการด้วย ประเภท+ต้นทาง+ปลายทาง (ชื่อซ้ำจับคู่ตามลำดับ); จำนวนหรือยอดต่างกัน = เปลี่ยนแปลง */
export function diffServices(before: DiffLine[], after: DiffLine[]): ServiceDiff {
  const pool = new Map<string, DiffLine[]>();
  for (const l of before) pool.set(keyOf(l), [...(pool.get(keyOf(l)) ?? []), l]);
  const added: DiffLine[] = [];
  const changed: ServiceDiff["changed"] = [];
  let unchanged = 0;
  for (const a of after) {
    const b = pool.get(keyOf(a))?.shift();
    if (!b) added.push(a);
    else if (D(b.quantity || 0).eq(D(a.quantity || 0)) && D(b.amount || 0).eq(D(a.amount || 0))) unchanged++;
    else changed.push({ before: b, after: a });
  }
  const removed = [...pool.values()].flat();
  const beforeTotal = sum(before);
  const afterTotal = sum(after);
  return { added, removed, changed, unchanged, beforeTotal: beforeTotal.toFixed(2), afterTotal: afterTotal.toFixed(2), delta: afterTotal.minus(beforeTotal).toFixed(2) };
}
