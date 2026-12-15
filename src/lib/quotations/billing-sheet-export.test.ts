import ExcelJS from "exceljs";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { buildBillingSheet, type SheetInput, type SheetResult } from "./billing-sheet";

vi.mock("server-only", () => ({}));
const { billingSheetPdf } = await import("./billing-sheet-pdf");
const { billingSheetXlsx } = await import("./billing-sheet-xlsx");

type Ok = Extract<SheetResult, { ok: true }>;
const ok = (r: SheetResult): Ok => {
  if (!r.ok) throw new Error(r.reason);
  return r;
};

// ข้อมูล golden เดียวกับ billing-sheet.test.ts (ระยอง 1 / ระยอง 5 / ยอดติดลบ)
const ORIGINAL: SheetInput = {
  revisionType: "ORIGINAL",
  phases: [{ start: "2026-03-23", end: "2029-12-31", monthlyTotal: "48845", byService: { DARK_FIBER: "24730", BANDWIDTH: "4115", SITE: "20000" } }],
  fallbackEnd: null,
  baseRevisions: null,
  billingStart: "2027-01",
  paidFrom: null,
  paidTo: null,
};
const AMEND: SheetInput = {
  revisionType: "AMENDMENT",
  phases: [{ start: "2026-03-23", end: "2029-12-31", monthlyTotal: "36460", byService: { BANDWIDTH: "16460", SITE: "20000" } }],
  fallbackEnd: null,
  baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-03-23", effectiveEnd: "2029-12-31", monthlyTotal: "32345" }] }],
  billingStart: "2027-01",
  paidFrom: null,
  paidTo: "2026-12-31",
};
const EXEMPT: SheetInput = {
  ...AMEND,
  phases: [{ start: "2026-01-01", end: "2026-12-31", monthlyTotal: "30000", byService: { SITE: "30000" } }],
  baseRevisions: [{ revisionNo: 1, phases: [{ phaseNo: 1, effectiveStart: "2026-01-01", effectiveEnd: "2026-12-31", monthlyTotal: "50000" }] }],
  billingStart: "2026-04",
  paidFrom: null,
  paidTo: "2026-03-31",
};
const META = { companyName: "บริษัท ทดสอบ จำกัด", docLabel: "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ 1 ของสัญญา บ.1/2569" };

describe("ส่งออก PDF ตารางคำนวณค่าบริการ", () => {
  it.each([
    ["สัญญาใหม่", ORIGINAL],
    ["ข้อตกลงแก้ไข", AMEND],
    ["ยอดติดลบ (ยกเว้น)", EXEMPT],
  ] as [string, SheetInput][])("%s → ได้ไฟล์ PDF ที่ถูกต้อง", async (_n, input) => {
    const buf = await billingSheetPdf(META, ok(buildBillingSheet(input)));
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(buf.byteLength).toBeGreaterThan(5_000);
  });

  it("Excel สรุป: หัวค่าบริการเดิมบอกที่มา (ตามสัญญา/ระบุเอง) เมื่อส่ง oldFeeLabel", async () => {
    const input: SheetInput = { ...ORIGINAL, revisionType: "AMENDMENT", paidTo: "2026-12-31", paidMonthly: "200000.00", billingStart: "2027-01", baseRevisions: null };
    const sheet = ok(buildBillingSheet(input));
    const buf = await billingSheetXlsx({ ...META, isAmendment: true, oldFeeLabel: "ตามสัญญา บ.15/2569" }, sheet, { billingStart: "2027-01", paidTo: "2026-12-31" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const text: string[] = [];
    wb.worksheets[1].eachRow((r) => r.eachCell((c) => text.push(String(c.value))));
    expect(text).toContain("ค่าบริการเดิม (ตามสัญญา บ.15/2569)");
  });

  it("Excel สรุป: ใบเสนอหลายระยะแจกแจงอัตราของแต่ละระยะ (ดึงจากรายการในใบเสนอ)", async () => {
    const input: SheetInput = {
      ...ORIGINAL,
      phases: [
        { start: "2026-03-23", end: "2027-06-30", monthlyTotal: "1100", byService: { DARK_FIBER: "1100" }, rates: { DARK_FIBER: ["1100"] } },
        { start: "2027-07-01", end: "2029-12-31", monthlyTotal: "1300", byService: { DARK_FIBER: "1300" }, rates: { DARK_FIBER: ["1300"] } },
      ],
    };
    const { summarySheet } = await load(input);
    const text: string[] = [];
    summarySheet.eachRow((r) => r.eachCell((c) => text.push(String(c.value))));
    expect(text).toContain("อัตราค่าบริการแยกตามระยะ");
    expect(text.filter((t) => t.startsWith("ระยะที่ ")).length).toBe(2);
    expect(text).toContain("1,100.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน");
    expect(text).toContain("1,300.00 บาทต่อ Core ต่อกิโลเมตรต่อเดือน");
  });

  it("Excel ตาราง: หลายระยะมีคอลัมน์ 'ระยะ' และตัวแบ่งหน้าพิมพ์ทุก 4 ปีปฏิทิน (จบ ธ.ค.); ระยะเดียวไม่มีคอลัมน์", async () => {
    const mk = (end: string, two: boolean): SheetInput => ({
      ...ORIGINAL,
      phases: two
        ? [
            { start: "2026-01-01", end: "2027-12-31", monthlyTotal: "1100", byService: { DARK_FIBER: "1100" } },
            { start: "2028-01-01", end, monthlyTotal: "1300", byService: { DARK_FIBER: "1300" } },
          ]
        : [{ start: "2026-01-01", end, monthlyTotal: "1100", byService: { DARK_FIBER: "1100" } }],
      billingStart: "2026-02",
    });
    const heads = (ws: ExcelJS.Worksheet) => {
      const out: string[] = [];
      ws.getRow(7).eachCell((c) => out.push(String(c.value)));
      return out;
    };
    const multi = await load(mk("2033-12-31", true));
    expect(heads(multi.ws)).toContain("ระยะ");
    // 8 ปี → แบ่งหน้าหลังแถว ธ.ค. ปีที่ 4 (แถวข้อมูลเริ่มที่แถว 8: ม.ค. 2026 = แถว 8 → ธ.ค. 2029 = แถว 8+47)
    const xml = await (await JSZip.loadAsync(multi.buf)).file("xl/worksheets/sheet1.xml")!.async("string");
    expect([...xml.matchAll(/<brk id="(\d+)"/g)].map((m) => Number(m[1]))).toEqual([55]);
    const single = await load(mk("2033-12-31", false));
    expect(heads(single.ws)).not.toContain("ระยะ");
  });

  it("สัญญายาว 20 ปี (240 แถว) และสัญญาหลายระยะ → ได้ PDF ที่ถูกต้อง (ตัวอักษรตารางย่อถึงขั้นต่ำแล้วขึ้นหน้าถัดไป)", async () => {
    const long: SheetInput = { ...ORIGINAL, phases: [{ ...ORIGINAL.phases[0], start: "2026-03-23", end: "2046-03-22" }] };
    const multi: SheetInput = {
      ...ORIGINAL,
      phases: [
        { start: "2026-03-23", end: "2027-06-30", monthlyTotal: "48845", byService: { DARK_FIBER: "24730", BANDWIDTH: "4115", SITE: "20000" } },
        { start: "2027-07-01", end: "2029-12-31", monthlyTotal: "60000", byService: { DARK_FIBER: "30000", BANDWIDTH: "10000", SITE: "20000" } },
      ],
    };
    for (const input of [long, multi]) {
      const buf = await billingSheetPdf(META, ok(buildBillingSheet(input)));
      expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    }
  });
});

const load = async (input: SheetInput) => {
  const sheet = ok(buildBillingSheet(input));
  const buf = await billingSheetXlsx(
    { ...META, isAmendment: input.revisionType !== "ORIGINAL" },
    sheet,
    { billingStart: input.billingStart!, paidTo: input.paidTo },
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return { ws: wb.worksheets[0], summarySheet: wb.worksheets[1], names: wb.worksheets.map((w) => w.name), sheet, buf };
};
// exceljs ไม่เขียนค่าที่คำนวณไว้เมื่อเป็น 0 หรือ "" (อ่านกลับเป็น undefined) — Excel คำนวณสูตรใหม่ตอนเปิดอยู่แล้ว
const result = (v: ExcelJS.CellValue) => Number((v as ExcelJS.CellFormulaValue).result ?? 0);
const isFormula = (v: ExcelJS.CellValue) => typeof v === "object" && v !== null && "formula" in v && !!(v as ExcelJS.CellFormulaValue).formula;
/** แถวข้อมูลของเดือน ym (คอลัมน์ A = วันเริ่มต้นของแถว) */
const rowOf = (ws: ExcelJS.Worksheet, ym: string) => {
  let found: ExcelJS.Row | undefined;
  ws.eachRow((r) => {
    const a = r.getCell(1).value;
    if (a instanceof Date && a.toISOString().slice(0, 7) === ym) found = r;
  });
  if (!found) throw new Error(`ไม่พบแถว ${ym}`);
  return found;
};
const dueCol = (ws: ExcelJS.Worksheet) => {
  let c = 0;
  ws.getRow(7).eachCell((cell, i) => {
    if (cell.value === "ที่ต้องชำระ") c = i;
  });
  return c;
};

describe("ส่งออก Excel ตารางคำนวณค่าบริการ", () => {
  it("มีเซลล์ป้อน B (C3 = วันที่ 1 ของเดือน) และ P (C4 = วันสิ้นสุดค่าบริการเดิมตามที่ส่ง)", async () => {
    const { ws } = await load(AMEND);
    expect((ws.getCell("C3").value as Date).toISOString().slice(0, 10)).toBe("2027-01-01");
    expect((ws.getCell("C4").value as Date).toISOString().slice(0, 10)).toBe("2026-12-31");
  });

  it("ไม่ได้บันทึก P (null) → C4 = เดือนก่อน B (ไม่ใช่เดือนแรกของสัญญา) และยอดเดือน B ยังเป็น 74,689.68", async () => {
    const { ws } = await load({ ...AMEND, paidTo: null });
    expect((ws.getCell("C4").value as Date).toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(result((ws.getCell("C5").value))).toBeCloseTo(74689.68, 2);
  });

  it("ที่ต้องชำระเป็นสูตรทุกแถว (เปลี่ยน B แล้วคำนวณใหม่) และค่าที่เก็บไว้ตรงกับหน้าจอ", async () => {
    const { ws, sheet } = await load(ORIGINAL);
    const col = dueCol(ws);
    expect(col).toBeGreaterThan(4);
    for (const r of sheet.rows) {
      const cell = rowOf(ws, r.month).getCell(col).value;
      expect(isFormula(cell)).toBe(true);
      expect((cell as ExcelJS.CellFormulaValue).result ?? "").toBe(r.due === null ? "" : Number(r.due));
    }
    expect(result(rowOf(ws, "2027-01").getCell(col).value)).toBeCloseTo(502630.81, 2);
  });

  it("ยอดติดลบ: แถว B เป็น ยกเว้น 0 แล้วยกไปหักเดือนถัดไป", async () => {
    const { ws } = await load(EXEMPT);
    const col = dueCol(ws);
    expect(result(rowOf(ws, "2026-04").getCell(col).value)).toBe(0);
    expect(result(rowOf(ws, "2026-05").getCell(col).value)).toBe(0);
    expect(result(rowOf(ws, "2026-06").getCell(col).value)).toBe(30000);
    expect(String((ws.getCell("C5").value as ExcelJS.CellFormulaValue).result)).toBe("-30000");
  });

  it("แยกเป็น 2 ชีต: ตารางรายเดือน (ไม่มีบล็อกสรุปท้ายตาราง) และสรุป", async () => {
    const { ws, names } = await load(ORIGINAL);
    expect(names).toEqual(["ตารางรายเดือน", "สรุป"]);
    let labels = 0;
    ws.eachRow((row) => {
      if (String(row.getCell(1).value ?? "").startsWith("หลักประกัน")) labels += 1;
    });
    expect(labels).toBe(0);
  });

  it("ชีตสรุป: ทั้งสัญญา 2,212,205.81 หลักประกัน ROUNDUP 221,221 ที่ต้องชำระอ้างสูตรจากชีตตาราง", async () => {
    const { summarySheet } = await load(ORIGINAL);
    let total: ExcelJS.CellValue = null;
    let guarantee: ExcelJS.CellValue = null;
    let due: ExcelJS.CellValue = null;
    summarySheet.eachRow((row) => {
      const label = String(row.getCell(1).value ?? "");
      if (label.startsWith("ค่าบริการทั้งสัญญา")) total = row.getCell(2).value;
      if (label.startsWith("หลักประกัน")) guarantee = row.getCell(2).value;
      if (label.startsWith("ที่ต้องชำระในเดือน")) due = row.getCell(2).value;
    });
    expect(isFormula(total)).toBe(true);
    expect((total as unknown as ExcelJS.CellFormulaValue).formula).toContain("ตารางรายเดือน");
    expect(result(total)).toBeCloseTo(2212205.81, 2);
    expect((guarantee as unknown as ExcelJS.CellFormulaValue).formula).toContain("ROUNDUP");
    expect(result(guarantee)).toBe(221221);
    expect((due as unknown as ExcelJS.CellFormulaValue).formula).toContain("$C$5");
    expect(result(due)).toBeCloseTo(502630.81, 2);
  });

  it("ชีตสรุปของข้อตกลงแก้ไข: มีค่าบริการเดิม (32,345.00) และส่วนต่างย้อนหลัง", async () => {
    const { summarySheet } = await load(AMEND);
    const cells: ExcelJS.CellValue[] = [];
    summarySheet.eachRow((row) => row.eachCell((c) => cells.push(c.value)));
    expect(cells).toContain(32345);
    expect(cells.filter((v) => typeof v === "string" && v.startsWith("ส่วนต่างย้อนหลัง")).length).toBe(1);
  });
});
