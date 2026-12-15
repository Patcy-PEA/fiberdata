const MAX = 5000;

/** "1-3, 5" → [1,2,3,5] (เรียง ไม่ซ้ำ; ข้ามข้อความที่ไม่ใช่เลข; ช่วงยาวเกิน 5,000 ตัดทิ้งส่วนเกิน) */
export function parseNumbers(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,\s]+/)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let n = a; n <= b && out.size < MAX; n++) out.add(n);
  }
  return [...out].sort((x, y) => x - y);
}

/** [1,2,3,5] → "1-3, 5" */
export function formatNumbers(nums: number[]): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j + 1;
  }
  return parts.join(", ");
}

/** กดเลือก/ยกเลิกเลขหนึ่งตัว แล้วจัดรูปใหม่ ("1-2" + 3 → "1-3") */
export function toggleNumber(text: string, n: number): string {
  const cur = parseNumbers(text);
  return formatNumbers(cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]);
}
