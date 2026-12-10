/** ตัวเลขอ้างอิงจากไฟล์ตัวอย่าง "รายละเอียดค่าบริการ.docx" (2 ระยะ + ใช้ร่วม) และ "รายละเอียดค่าบริการ 2.docx" (ขั้นต่ำ ADSS) */
import { describe, expect, it } from "vitest";
import { emptyLine, type LineDraft } from "@/lib/contracts/validate";
import { buildQuotationDoc, rangesText, thaiLongDate } from "./document";
import { draftToContractPhases } from "./to-contract";
import { nextDayDmy, parseQuotation, type QuotationDraft } from "./validate";

const line = (p: Partial<LineDraft> & Pick<LineDraft, "serviceType">): LineDraft => ({ ...emptyLine(p.serviceType), ...p });
const df = (origin: string, destination: string, km: string, sharedWith: string[] = []) => line({ serviceType: "DARK_FIBER", cableType: "ADSS", origin, destination, quantity: "2", distanceKm: km, sharedWith });
const bw = (origin: string, destination: string, mbps: string, sharedWith: string[] = []) => line({ serviceType: "BANDWIDTH", origin, destination, quantity: mbps, circuitCount: "1", sharedWith });
const site = (origin: string, sharedWith: string[] = []) => line({ serviceType: "SITE", origin, quantity: "1", sharedWith });

const LUM = "c-lum";
const SIAM = "c-siam";
const NAMES = { [LUM]: "บริษัท ลูมินัส ตัวอย่าง จำกัด", [SIAM]: "บริษัท สยาม ตัวอย่าง จำกัด" };

const sample1: QuotationDraft = {
  customerId: "c-main",
  letterNo: "",
  letterDate: "",
  enclosureNo: "1",
  revisionType: "ORIGINAL",
  baseContractId: "",
  contractEnd: "31/12/2572",
  note: "",
  phases: [
    {
      effectiveStart: "25/06/2569",
      effectiveEnd: "30/06/2569",
      lines: [
        df("A", "B", "13.681"),
        df("B", "C", "11.399"),
        df("C", "D", "17.673"),
        bw("S1", "HQ", "2"),
        bw("S1", "DRC", "2"),
        bw("S2", "S1", "10"),
        bw("S1", "S3", "10"),
        bw("S3", "S2", "10"),
        site("S2"),
        site("S1"),
        site("S3"),
      ],
    },
    {
      effectiveStart: "01/07/2569",
      effectiveEnd: "31/12/2572",
      lines: [
        df("B", "C", "11.399", [LUM]),
        df("C", "D", "17.673"),
        bw("S1", "HQ", "2"),
        bw("S1", "DRC", "2"),
        bw("S2", "S1", "10", [LUM]),
        bw("S1", "S3", "10", [LUM]),
        bw("S3", "S2", "10", [LUM]),
        site("S2", [SIAM]),
        site("S1", [SIAM]),
        site("S3", [SIAM]),
      ],
    },
  ],
};

function parsed(d: QuotationDraft) {
  const r = parseQuotation(d);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.data;
}

describe("parseQuotation — ยอดตามสูตรเดียวกับสัญญา", () => {
  it("ไฟล์ตัวอย่าง 1: ระยะที่ 1 = 194,011.60 · ระยะที่ 2 (หารใช้ร่วม) = 105,512.00", () => {
    const q = parsed(sample1);
    expect(q.phases.map((p) => p.monthlyTotal)).toEqual(["194011.60", "105512.00"]);
    expect(q.phases[1].effectiveEnd).toBe("2029-12-31");
    expect(q.phases[1].lines[0].monthlyAmount).toBe("12538.90");
  });

  it("ไฟล์ตัวอย่าง 2: Dark Fiber 2 core × 5.9 km < 30 core.km → บวกค่าบำรุงรักษา 11,750", () => {
    const q = parsed({ ...sample1, phases: [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [df("X", "Y", "5.90"), bw("P1", "P3", "2"), site("P3"), site("P5")] }] });
    expect(q.phases[0].monthlyTotal).toBe(String(12980 + 11750 + 4115 + 20000) + ".00");
  });

  it("ระยะเดียวไม่ต้องมีวันที่ · หลายระยะต้องมีวันเริ่ม และวันสิ้นสุดว่างได้เฉพาะระยะสุดท้าย", () => {
    expect(parseQuotation({ ...sample1, phases: [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [site("S")] }] }).ok).toBe(true);
    const r = parseQuotation({ ...sample1, phases: [{ ...sample1.phases[0], effectiveEnd: "" }, { ...sample1.phases[1], effectiveStart: "" }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["phases.0.effectiveEnd", "phases.1.effectiveStart"]);
  });

  it("ยอดที่กรอกเองเก็บเป็น manualAmount", () => {
    const q = parsed({ ...sample1, phases: [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [{ ...site("S"), monthlyAmount: "7,500" }] }] });
    expect(q.phases[0].lines[0]).toMatchObject({ monthlyAmount: "7500.00", manualAmount: "7500.00" });
    expect(parsed({ ...sample1, phases: [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [site("S")] }] }).phases[0].lines[0].manualAmount).toBeNull();
  });
});

describe("buildQuotationDoc — ตรงกับไฟล์ตัวอย่าง", () => {
  const doc = buildQuotationDoc(parsed(sample1), NAMES);

  it("หัวระยะ + ยอดต่อเดือน", () => {
    expect(doc.enclosure).toBe("สิ่งที่ส่งมาด้วย 1.");
    expect(doc.phases[0].heading).toEqual({ label: "ระยะที่ 1", rest: " ตั้งแต่วันที่ 25 มิถุนายน 2569 ถึงวันที่ 30 มิถุนายน 2569" });
    expect(doc.phases[1].heading?.rest).toBe(" ตั้งแต่วันที่ 1 กรกฎาคม 2569 ถึงวันที่ 31 ธันวาคม 2572");
    expect(doc.phases[0].totalText).toBe("มีค่าบริการเท่ากับ 194,011.60 บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)");
  });

  it("หมวด ยอดรวม และหมายเหตุใช้ร่วม", () => {
    const [f, b, s] = doc.phases[1].sections;
    expect([f.title, b.title, s.title]).toEqual(["1. ค่าบริการเส้นใยแก้วนำแสง (Dark Fiber)", "2. ค่าบริการเส้นใยแก้วนำแสงแบบช่องสัญญาณ (Bandwidth)", "3. ค่าอำนวยการสถานที่"]);
    expect(f.rateText).toBe("อัตราค่าบริการ 1,100.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน");
    expect([f.total, b.total, s.total]).toEqual(["51,419.50", "39,092.50", "15,000.00"]);
    expect(f.rows[0].cells).toEqual(["1.", "B", "C", "2", "11.399", "2", "12,538.90"]);
    expect(b.notes).toEqual(["ลำดับที่ 3. - 5. บริษัทฯ ใช้บริการและรับผิดชอบค่าใช้จ่ายร่วมกับบริษัท ลูมินัส ตัวอย่าง จำกัด", "ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม"]);
    expect(f.widths.reduce((a, b) => a + b)).toBe(9067);
    expect(s.widths.reduce((a, b) => a + b)).toBe(9067);
  });

  it("ระยะเดียว ไม่มีใช้ร่วม → ไม่มีหัวระยะ ไม่มีคอลัมน์ใช้ร่วม และมีแถวค่าบำรุงรักษา ADSS", () => {
    const one = buildQuotationDoc(parsed({ ...sample1, phases: [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [df("X", "Y", "5.90")] }] }), {});
    const sec = one.phases[0].sections[0];
    expect(one.phases[0].heading).toBeNull();
    expect(sec.headers.some((h) => h.startsWith("ใช้ร่วมกัน"))).toBe(false);
    expect(sec.minRow).toEqual({ no: "2.", text: "ค่าบำรุงรักษาเส้นใยแก้วนำแสง ในกรณีที่ใช้ต่ำกว่า 30 Core.Km", amount: "11,750.00" });
    expect(sec.total).toBe("24,730.00");
    expect(sec.rows[0].cells[4]).toBe("5.90");
    expect(sec.notes).toEqual(["ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม"]);
  });

  it("หมายเหตุใต้ตาราง: ไม่เคยแก้ = ข้อความ VAT ตั้งต้น · ที่ผู้ใช้พิมพ์ (1 บรรทัด = 1 ข้อ) แทนที่ตั้งต้น · ลบหมด = ไม่มีหมายเหตุ · ทิ้งประเภทที่ไม่มีในระยะ", () => {
    const base = { effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", lines: [df("X", "Y", "5.90")] };
    const notesOf = (sectionNotes?: Record<string, string>) => buildQuotationDoc(parsed({ ...sample1, phases: [{ ...base, sectionNotes }] }), {}).phases[0].sections[0].notes;
    expect(notesOf()).toEqual(["ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม"]);
    const q = parsed({ ...sample1, phases: [{ ...base, sectionNotes: { DARK_FIBER: " ข้อ ก \r\n\r\nข้อ ข ", SITE: "ไม่มีหมวดนี้" } }] });
    expect(q.phases[0].sectionNotes).toEqual({ DARK_FIBER: "ข้อ ก \r\n\r\nข้อ ข" });
    expect(notesOf({ DARK_FIBER: "ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม\nข้อ ก" })).toEqual(["ค่าบริการยังไม่รวมภาษีมูลค่าเพิ่ม", "ข้อ ก"]);
    expect(notesOf({ DARK_FIBER: "  " })).toEqual([]);
  });

  it("ช่วยจัดรูป", () => {
    expect(rangesText([1, 3, 4, 5])).toBe("1., 3. - 5.");
    expect(thaiLongDate("2026-07-01")).toBe("1 กรกฎาคม 2569");
  });
});

describe("draftToContractPhases — นำใบเสนอเข้าฟอร์มสัญญา", () => {
  it("คงรายการและยอด · ส่งวันที่ของทุกระยะต่อไปสัญญา", () => {
    const phases = draftToContractPhases(parsed(sample1).phases);
    expect(phases).toHaveLength(2);
    expect(phases[0]).toMatchObject({ effectiveStart: "25/06/2569", effectiveEnd: "30/06/2569" });
    expect(phases[1].effectiveEnd).toBe("31/12/2572");
    expect(phases[1].lines[0]).toMatchObject({ serviceType: "DARK_FIBER", origin: "B", quantity: "2", distanceKm: "11.399", sharedWith: [LUM], monthlyAmount: "" });
  });
});

describe("วันที่บังคับ", () => {
  it("สัญญาใหม่: ทุกระยะต้องมีทั้งวันเริ่มและวันสิ้นสุด (ใช้คำนวณหลักประกัน)", () => {
    const r = parseQuotation({ ...sample1, phases: [{ effectiveStart: "", effectiveEnd: "", lines: [site("S")] }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toMatchObject({ "phases.0.effectiveStart": "ระบุวันที่เริ่มมีผล", "phases.0.effectiveEnd": "ระบุวันสิ้นสุดสัญญา" });
  });

  it("แก้ไขสัญญาเดิม: ต้องมีทั้งวันเริ่มและวันสิ้นสุดเหมือนกัน", () => {
    const d = { ...sample1, revisionType: "AMENDMENT" as const, baseContractId: "k1" };
    expect(parseQuotation({ ...d, phases: [{ effectiveStart: "01/01/2570", effectiveEnd: "31/12/2572", lines: [site("S")] }] }).ok).toBe(true);
    expect(parseQuotation({ ...d, phases: [{ effectiveStart: "01/01/2570", effectiveEnd: "", lines: [site("S")] }] }).ok).toBe(false);
    expect(parseQuotation({ ...d, phases: [{ effectiveStart: "", effectiveEnd: "31/12/2572", lines: [site("S")] }] }).ok).toBe(false);
  });
});

describe("nextDayDmy (วันเริ่มระยะถัดไป = วันถัดจากวันสิ้นสุดระยะก่อน)", () => {
  it("บวก 1 วัน รวมข้ามเดือน/ปี/ปีอธิกสุรทิน (พ.ศ.)", () => {
    expect(nextDayDmy("12/12/2569")).toBe("13/12/2569");
    expect(nextDayDmy("31/12/2569")).toBe("01/01/2570");
    expect(nextDayDmy("30/04/2569")).toBe("01/05/2569");
    expect(nextDayDmy("28/02/2567")).toBe("29/02/2567"); // 2567 = ค.ศ. 2024 ปีอธิกสุรทิน
    expect(nextDayDmy("28/02/2569")).toBe("01/03/2569");
  });

  it("ว่างหรือวันที่ไม่ถูกต้อง/พิมพ์ไม่ครบ = ว่าง", () => {
    expect(nextDayDmy("")).toBe("");
    expect(nextDayDmy("  ")).toBe("");
    expect(nextDayDmy("12/12/256")).toBe("");
    expect(nextDayDmy("31/02/2569")).toBe("");
  });
});
