import { describe, expect, it } from "vitest";
import { diffRevision } from "./edit-diff";
import { emptyLine, type LineDraft, type RevisionDraft } from "./validate";

const names = (id: string) => ({ c1: "บริษัท ก", c2: "บริษัท ข" })[id] ?? id;
const ln = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine("DARK_FIBER"), origin: "A", destination: "B", quantity: "2", distanceKm: "5", ...o });
const rev = (lines: LineDraft[], o: Partial<RevisionDraft> = {}): RevisionDraft => ({
  revisionType: "AMENDMENT",
  signedDate: "01/10/2569",
  documentRefs: "",
  note: "",
  guaranteeAmount: "",
  phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines }],
  ...o,
});
const diff = (a: RevisionDraft, b: RevisionDraft, extra = {}) => diffRevision(a, b, { names, ...extra });

describe("diffRevision", () => {
  it("ไม่แก้อะไร → ว่าง", () => {
    expect(diff(rev([ln({})]), rev([ln({})]))).toEqual([]);
  });

  it("แก้ช่องของแถวเดิม → changed พร้อมค่าก่อน/หลัง", () => {
    const r = diff(rev([ln({})]), rev([ln({ quantity: "4", note: "ใหม่" })]));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "changed", group: "ระยะที่ 1", title: "Dark Fiber · A → B" });
    expect(r[0].fields).toEqual([
      { label: "จำนวน", from: "2", to: "4" },
      { label: "หมายเหตุ", from: "—", to: "ใหม่" },
    ]);
  });

  it("ต้น⇄ปลายสลับกัน = แถวเดียวกัน ไม่นับเป็นเพิ่ม/ลบ", () => {
    const r = diff(rev([ln({})]), rev([ln({ origin: "B", destination: "A" })]));
    expect(r.map((x) => x.kind)).toEqual(["changed"]);
    expect(r[0].fields[0]).toEqual({ label: "เส้นทาง", from: "A → B", to: "B → A" });
  });

  it("แก้ชื่อเส้นทางของแถว → จับคู่เป็น changed (ไม่ใช่ลบ+เพิ่ม)", () => {
    const r = diff(rev([ln({})]), rev([ln({ destination: "C" })]));
    expect(r.map((x) => x.kind)).toEqual(["changed"]);
    expect(r[0].fields[0]).toEqual({ label: "เส้นทาง", from: "A → B", to: "A → C" });
  });

  it("เพิ่ม/ลบแถวต่างหมวด", () => {
    const r = diff(rev([ln({})]), rev([ln({}), ln({ serviceType: "BANDWIDTH", origin: "X", destination: "Y", quantity: "1" })]));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "added", title: "Bandwidth · X → Y" });
    const back = diff(rev([ln({}), ln({ serviceType: "BANDWIDTH", origin: "X", destination: "Y" })]), rev([ln({})]));
    expect(back[0]).toMatchObject({ kind: "removed", title: "Bandwidth · X → Y" });
  });

  it("คู่ใช้ร่วมแสดงเป็นชื่อบริษัท", () => {
    const r = diff(rev([ln({})]), rev([ln({ sharedWith: ["c1", "c2"] })]));
    expect(r[0].fields).toEqual([{ label: "ใช้ร่วมกับ", from: "—", to: "บริษัท ก, บริษัท ข" }]);
  });

  it("ข้อมูลเอกสาร: วันที่ลงนาม/หมายเหตุ/ไฟล์ใหม่ และช่วงเวลาของระยะ", () => {
    const after = rev([ln({})], { signedDate: "02/10/2569", note: "x" });
    after.phases[0].effectiveEnd = "30/09/2573";
    const r = diff(rev([ln({})]), after, { newFiles: 2 });
    expect(r.map((x) => `${x.group}|${x.title}`)).toEqual(["ข้อมูลเอกสาร|วันที่ลงนาม", "ข้อมูลเอกสาร|หมายเหตุของฉบับ", "ข้อมูลเอกสาร|ไฟล์แนบใหม่ 2 ไฟล์", "ระยะที่ 1|ช่วงเวลาของระยะ"]);
  });

  it("เทียบกับฉบับว่าง (สร้างสัญญาใหม่) → เพิ่มระยะ + เพิ่มทุกแถว พร้อมข้อมูลของแถว", () => {
    const after = rev([ln({}), ln({ serviceType: "SITE", origin: "S", destination: "", quantity: "1" })]);
    const r = diff({ ...after, signedDate: "", phases: [] }, after);
    expect(r.filter((x) => x.group === "ระยะที่ 1").map((x) => `${x.kind}|${x.title}`)).toEqual(["added|เพิ่มระยะที่ 1", "added|Dark Fiber · A → B", "added|สถานที่ · S"]);
    expect(r.find((x) => x.title === "Dark Fiber · A → B")?.fields).toContainEqual({ label: "จำนวน", from: "", to: "2" });
  });

  it("เปลี่ยนประเภทเอกสาร (เพิ่มเอกสารการเปลี่ยนแปลง)", () => {
    const r = diff(rev([ln({})]), rev([ln({})], { revisionType: "ATTACHMENT_CHANGE" }));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ group: "ข้อมูลเอกสาร", title: "ประเภทเอกสาร" });
  });
});
