/**
 * สรุปการเปลี่ยนแปลงในฟอร์มสัญญา (แก้ไข / เพิ่มเอกสารการเปลี่ยนแปลง / สร้างใหม่เทียบกับฉบับว่าง) เพื่อแสดงให้ยืนยันก่อนบันทึก (pure — มี unit test)
 * รายการในระยะไม่มี id → จับคู่ด้วยหมวด+เส้นทาง (ต้น⇄ปลาย) ก่อน แล้วจับคู่ที่เหลือของหมวดเดียวกันตามลำดับ (= แก้ชื่อเส้นทาง)
 */
import { CABLE_LABEL, GUARANTEE_TYPE_LABEL, REVISION_TYPE_LABEL, SERVICE_TYPE_LABEL } from "./labels";
import { routeKey } from "./routes";
import type { GuaranteeDraft, LineDraft, RevisionDraft } from "./validate";

export type FieldChange = { label: string; from: string; to: string };
export type EditItem = { kind: "changed" | "added" | "removed"; group: string; title: string; fields: FieldChange[] };

const GENERAL = "ข้อมูลเอกสาร";
const show = (v: string) => v.trim() || "—";

const lineTitle = (l: LineDraft) => `${l.serviceType ? SERVICE_TYPE_LABEL[l.serviceType] : "—"} · ${l.origin.trim() || "—"}${l.destination.trim() ? ` → ${l.destination.trim()}` : ""}`;
const lineKey = (l: LineDraft) => `${l.serviceType}|${routeKey(l.origin, l.destination)}|${l.cableType}`;

/** ข้อมูลของแถวที่แสดงเมื่อเพิ่ม/ลบ (เฉพาะช่องที่กรอก) */
function lineSummary(l: LineDraft, names: (id: string) => string): FieldChange[] {
  return lineFields(names)
    .map(({ label, get }) => ({ label, v: get(l) }))
    .filter(({ v }) => v.trim() && v !== "คำนวณอัตโนมัติ")
    .map(({ label, v }) => ({ label, from: "", to: v }));
}

const lineFields = (names: (id: string) => string): { label: string; get: (l: LineDraft) => string }[] => [
  { label: "ชนิดสาย", get: (l) => (l.cableType ? CABLE_LABEL[l.cableType] : "") },
  { label: "จำนวน", get: (l) => l.quantity },
  { label: "จำนวนวงจร", get: (l) => l.circuitCount },
  { label: "เลข core", get: (l) => l.coreNumbers },
  { label: "ระยะทาง (km)", get: (l) => l.distanceKm },
  { label: "อัตรา", get: (l) => l.rate },
  { label: "ค่าบริการ/เดือน", get: (l) => l.monthlyAmount.trim() || "คำนวณอัตโนมัติ" },
  { label: "ใช้ร่วมกับ", get: (l) => l.sharedWith.map(names).join(", ") },
  { label: "หมายเหตุ", get: (l) => l.note },
];

const same = (a: LineDraft, b: LineDraft, names: (id: string) => string) => lineFields(names).every(({ get }) => get(a).trim() === get(b).trim());

function lineChanges(before: LineDraft, after: LineDraft, names: (id: string) => string): FieldChange[] {
  const out: FieldChange[] = [];
  const route = (l: LineDraft) => `${l.origin.trim()}${l.destination.trim() ? ` → ${l.destination.trim()}` : ""}`;
  if (route(before) !== route(after)) out.push({ label: "เส้นทาง", from: show(route(before)), to: show(route(after)) });
  for (const { label, get } of lineFields(names)) {
    const a = get(before).trim();
    const b = get(after).trim();
    if (a !== b) out.push({ label, from: show(a), to: show(b) });
  }
  return out;
}

const guaranteeText = (gs: GuaranteeDraft[] | undefined, fallback: string) => {
  const rows = (gs ?? []).filter((g) => g.type || g.amount.trim());
  if (!rows.length) return fallback.trim();
  return rows.map((g) => [g.type ? GUARANTEE_TYPE_LABEL[g.type] : "", g.amount.trim(), g.validFrom, g.noExpiry ? "ไม่มีวันหมดอายุ" : g.validTo, g.note.trim()].filter(Boolean).join(" · ")).join(" | ");
};

export function diffRevision(
  before: RevisionDraft,
  after: RevisionDraft,
  opts: { names: (id: string) => string; newFiles?: number; reason?: string },
): EditItem[] {
  const items: EditItem[] = [];
  const general = (label: string, a: string, b: string) => {
    if (a.trim() !== b.trim()) items.push({ kind: "changed", group: GENERAL, title: label, fields: [{ label, from: show(a), to: show(b) }] });
  };
  general("ประเภทเอกสาร", REVISION_TYPE_LABEL[before.revisionType], REVISION_TYPE_LABEL[after.revisionType]);
  general("วันที่ลงนาม", before.signedDate, after.signedDate);
  general("หมายเหตุของฉบับ", before.note, after.note);
  general("หลักประกัน", guaranteeText(before.guarantees, before.guaranteeAmount), guaranteeText(after.guarantees, after.guaranteeAmount));
  if (opts.newFiles) items.push({ kind: "added", group: GENERAL, title: `ไฟล์แนบใหม่ ${opts.newFiles} ไฟล์`, fields: [] });

  const count = Math.max(before.phases.length, after.phases.length);
  for (let i = 0; i < count; i++) {
    const group = `ระยะที่ ${i + 1}`;
    const pb = before.phases[i];
    const pa = after.phases[i];
    if (!pa) {
      items.push({ kind: "removed", group, title: `ลบ${group}`, fields: [] });
      continue;
    }
    if (!pb) {
      items.push({ kind: "added", group, title: `เพิ่ม${group}`, fields: [{ label: "ช่วงเวลา", from: "", to: `${show(pa.effectiveStart)} – ${show(pa.effectiveEnd)}` }] });
    } else {
      const period: FieldChange[] = [];
      if (pb.effectiveStart.trim() !== pa.effectiveStart.trim()) period.push({ label: "วันเริ่ม", from: show(pb.effectiveStart), to: show(pa.effectiveStart) });
      if (pb.effectiveEnd.trim() !== pa.effectiveEnd.trim()) period.push({ label: "วันสิ้นสุด", from: show(pb.effectiveEnd), to: show(pa.effectiveEnd) });
      if (period.length) items.push({ kind: "changed", group, title: "ช่วงเวลาของระยะ", fields: period });
    }

    const oldLines = (pb?.lines ?? []).filter((l) => l.serviceType);
    const newLines = pa.lines.filter((l) => l.serviceType);
    const left = [...oldLines];
    const pairs: [LineDraft, LineDraft][] = [];
    const added: LineDraft[] = [];
    for (const n of newLines) {
      const at = left.findIndex((o) => lineKey(o) === lineKey(n));
      if (at >= 0) pairs.push([left.splice(at, 1)[0], n]);
      else added.push(n);
    }
    // ที่เหลือของหมวดเดียวกัน = แก้ชื่อเส้นทาง/ชนิดสาย (จับคู่ตามลำดับ)
    const removed: LineDraft[] = [];
    for (const o of left) {
      const at = added.findIndex((n) => n.serviceType === o.serviceType);
      if (at >= 0) pairs.push([o, added.splice(at, 1)[0]]);
      else removed.push(o);
    }
    for (const [o, n] of pairs) {
      if (same(o, n, opts.names) && lineKey(o) === lineKey(n) && o.origin.trim() === n.origin.trim() && o.destination.trim() === n.destination.trim()) continue;
      items.push({ kind: "changed", group, title: lineTitle(n), fields: lineChanges(o, n, opts.names) });
    }
    for (const n of added) items.push({ kind: "added", group, title: lineTitle(n), fields: lineSummary(n, opts.names) });
    for (const o of removed) items.push({ kind: "removed", group, title: lineTitle(o), fields: lineSummary(o, opts.names).map((f) => ({ ...f, from: f.to, to: "" })) });
  }
  return items;
}
