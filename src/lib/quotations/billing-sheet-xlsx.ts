/**
 * Excel (.xlsx) ตารางคำนวณค่าบริการ — 2 ชีต: "ตารางรายเดือน" (สูตร) และ "สรุป" (อ้างสูตรจากชีตแรก)
 * เซลล์ป้อน: C3 = เดือนเริ่มเรียกเก็บ (B), C4 = ชำระเดิมไว้ถึงวันที่ (P, เฉพาะแก้ไข)
 * ยอดต่อประเภทบริการ/วัน/อัตราเป็นค่า; "ที่ต้องชำระ", ผลต่างสะสม (C5), ยอดยกไป, ผลรวมและหลักประกันเป็นสูตร
 * จึงแก้ B ในไฟล์แล้วคำนวณใหม่ได้ (สูตรมีค่าที่คำนวณแล้วแนบไว้ด้วย โปรแกรมที่ไม่คำนวณซ้ำก็เห็นตัวเลขถูก)
 * P ลดลงได้ในไฟล์ (แถวที่ชำระไว้จะเป็น 0) แต่เพิ่มเกินที่ส่งออกไม่ได้ — ให้ส่งออกใหม่จากระบบ
 */
import "server-only";
import ExcelJS from "exceljs";
import { D, lastDayOf, sum, type ISODate, type Money, type YearMonth } from "@/lib/billing";
import { fmtSheetDate, fmtSheetMonth, prevMonth, type SheetResult } from "./billing-sheet";
import { serviceRateText } from "./document";

/** รูปแบบวันที่ปฏิทินพุทธ (พ.ศ.) ของ Excel ภาษาไทย — `E` ท้าย LCID = ใช้ปฏิทินพุทธศักราช */
const BE_DATE = "[$-107041E]d mmm yyyy";
const BE_MONTH = "[$-107041E]mmm yyyy";

const FONT = "TH Sarabun New";
const MONEY = "#,##0.00";
const GREY = "FF6B7280";
const HEAD_FILL = "FFF7F4FC";
const B_FILL = "FFFDF1C9";

const TABLE_SHEET = "ตารางรายเดือน";
const INK = "FF1B2A41";
const LINE = "FFE5E7EB";

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export async function billingSheetXlsx(
  meta: { companyName: string; docLabel: string; isAmendment: boolean; oldFeeLabel?: string },
  sheet: Extract<SheetResult, { ok: true }>,
  months: { billingStart: YearMonth; paidTo: ISODate | null },
): Promise<Buffer> {
  const { columns, rows, summary, phases, oldPhases } = sheet;
  const wb = new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  const ws = wb.addWorksheet(TABLE_SHEET, { views: [{ state: "frozen", ySplit: 7 }] });

  const nS = columns.length;
  const chargeI = 5 + nS;
  const paidI = meta.isAmendment ? chargeI + 1 : null;
  const dueI = (paidI ?? chargeI) + 1;
  const noteI = dueI + 1;
  const carryI = noteI + 1;
  const multiPhase = phases.length > 1;
  const phaseI = carryI + 1; // คอลัมน์ 'ระยะ' ต่อท้าย (เฉพาะหลายระยะ) — ไม่กระทบตำแหน่งคอลัมน์ที่สูตรอ้างอิง
  const phaseOf = (from: string) => Math.max(0, phases.findIndex((ph) => from >= ph.start && from <= ph.end));
  const L = (i: number) => ws.getColumn(i).letter;
  const first = 8;
  const last = first + rows.length - 1;
  const rng = (i: number) => `${L(i)}$${first}:${L(i)}$${last}`;
  const BEND = "EOMONTH($C$3,0)";

  // ───── ส่วนหัว + เซลล์ป้อน ─────
  ws.getCell("A1").value = "ตารางคำนวณค่าบริการ";
  ws.getCell("A1").font = { name: FONT, size: 20, bold: true };
  ws.getCell("A2").value = `${meta.companyName} · ${meta.docLabel}`;
  ws.getCell("A3").value = "เดือนเริ่มเรียกเก็บ (B)";
  ws.getCell("C3").value = utc(`${months.billingStart}-01`);
  ws.getCell("C3").numFmt = BE_MONTH;
  if (meta.isAmendment) {
    ws.getCell("A4").value = "ชำระเดิมไว้ถึงวันที่ (P)";
    ws.getCell("C4").value = utc(months.paidTo ?? lastDayOf(prevMonth(months.billingStart)));
    ws.getCell("C4").numFmt = BE_DATE;
  }
  for (const a of ["C3", "C4"]) ws.getCell(a).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF3C4" } };
  ws.getCell("A5").value = "ผลต่างสะสมถึง B";
  ws.getCell("E3").value = "เดือนที่คาดว่าจะเริ่มเรียกเก็บเป็นประมาณการ — แก้ช่องสีเหลืองแล้วตารางคำนวณใหม่";
  ws.getCell("E5").value = "ติดลบ = ยกเว้น และยกไปหักลบเดือนถัดไป";
  for (const a of ["E3", "E5"]) ws.getCell(a).font = { name: FONT, size: 12, italic: true, color: { argb: GREY } };

  // ───── หัวตาราง ─────
  const headers = ["วันเริ่มต้น", "วันสิ้นสุด", "จำนวนวัน", "จำนวนวันในเดือน", ...columns.map((c) => c.label), "รวมค่าบริการ", ...(paidI ? ["ชำระไว้"] : []), "ที่ต้องชำระ", "หมายเหตุ", "ยอดยกไป (ตัวช่วยคำนวณ)"];
  headers.forEach((h, i) => {
    const c = ws.getRow(7).getCell(i + 1);
    c.value = h;
    c.font = { name: FONT, size: 14, bold: true };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } };
    c.border = { bottom: { style: "thin" } };
  });

  if (multiPhase) {
    const c = ws.getRow(7).getCell(phaseI);
    c.value = "ระยะ";
    c.font = { name: FONT, size: 14, bold: true };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } };
    c.border = { bottom: { style: "thin" } };
  }

  // ───── ค่าที่คำนวณไว้ล่วงหน้า (ไว้เป็นผลลัพธ์ของสูตร) ─────
  const upToB = rows.filter((r) => r.month <= months.billingStart);
  const X: Money = sum(upToB.map((r) => r.charge)).minus(sum(upToB.map((r) => r.paid ?? 0)));
  ws.getCell("C5").value = {
    formula: `SUMIFS(${rng(chargeI)},${rng(1)},"<="&${BEND})${paidI ? `-SUMIFS(${rng(paidI)},${rng(1)},"<="&${BEND})` : ""}`,
    result: X.toNumber(),
  };
  ws.getCell("C5").numFmt = MONEY;

  let carry = D(0);
  rows.forEach((r, k) => {
    const n = first + k;
    const row = ws.getRow(n);
    const me = `EOMONTH($A${n},0)`;
    const cc = `${L(chargeI)}${n}`;
    const prevCarry = `${L(carryI)}${n - 1}`;
    const isB = r.month === months.billingStart;

    row.getCell(1).value = utc(r.from);
    row.getCell(2).value = utc(r.to);
    row.getCell(1).numFmt = row.getCell(2).numFmt = BE_DATE;
    row.getCell(3).value = r.days;
    row.getCell(4).value = r.daysInMonth;
    columns.forEach((c, i) => {
      const cell = row.getCell(5 + i);
      cell.value = Number(r.amounts[c.key]);
      cell.numFmt = MONEY;
    });
    row.getCell(chargeI).value = { formula: `SUM(${L(5)}${n}:${L(4 + nS)}${n})`, result: Number(r.charge) };
    if (paidI && r.paid !== null) row.getCell(paidI).value = { formula: `IF($A${n}<=EOMONTH($C$4,0),${Number(r.paid)},0)`, result: Number(r.paid) };

    // ยอดยกไปหลังเดือนนี้ + ที่ต้องชำระ + หมายเหตุ (ตรรกะเดียวกับ buildBillingSheet)
    if (r.month < months.billingStart) carry = D(0);
    else if (isB) carry = X.isNegative() ? X.negated() : D(0);
    else carry = carry.minus(r.charge).isNegative() ? D(0) : carry.minus(r.charge);
    const carryF = k === 0 ? `IF(${me}=${BEND},MAX(0,-$C$5),0)` : `IF(${me}<${BEND},0,IF(${me}=${BEND},MAX(0,-$C$5),MAX(0,${prevCarry}-${cc})))`;
    const dueF = k === 0 ? `IF(${me}<${BEND},"",IF(${me}=${BEND},MAX(0,$C$5),${cc}))` : `IF(${me}<${BEND},"",IF(${me}=${BEND},MAX(0,$C$5),MAX(0,${cc}-${prevCarry})))`;
    const noteF = k === 0 ? `IF(${me}=${BEND},IF($C$5<0,"ยกเว้น",""),"")` : `IF(${me}=${BEND},IF($C$5<0,"ยกเว้น",""),IF(AND(${me}>${BEND},${prevCarry}>0),"หักลบยอดชำระเกิน",""))`;
    row.getCell(carryI).value = { formula: carryF, result: carry.toNumber() };
    row.getCell(dueI).value = { formula: dueF, result: r.due === null ? "" : Number(r.due) };
    row.getCell(noteI).value = { formula: noteF, result: r.note === "EXEMPT" ? "ยกเว้น" : r.note === "OFFSET" ? "หักลบยอดชำระเกิน" : "" };

    for (let i = chargeI; i <= carryI; i++) if (i !== noteI) row.getCell(i).numFmt = MONEY;
    if (multiPhase) {
      const pi = phaseOf(r.from);
      row.getCell(phaseI).value = `ระยะที่ ${pi + 1}`;
      row.getCell(phaseI).alignment = { horizontal: "center" };
      // เริ่มระยะใหม่ → เส้นคั่นหนาด้านบน
      if (k > 0 && pi !== phaseOf(rows[k - 1].from)) for (let i = 1; i <= phaseI; i++) row.getCell(i).border = { top: { style: "medium" } };
    }
    // หน้าพิมพ์ละไม่เกิน 4 ปีปฏิทิน จบที่เดือน ธ.ค. (ตรงกับ PDF)
    if (k < rows.length - 1 && r.month.slice(5, 7) === "12" && (Number(r.month.slice(0, 4)) - Number(rows[0].month.slice(0, 4)) + 1) % 4 === 0) row.addPageBreak();
    row.eachCell((c) => {
      c.font = { name: FONT, size: 14, bold: isB, color: Number(c.col) === carryI ? { argb: GREY } : undefined };
      if (isB) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: B_FILL } };
    });
  });

  // ───── แถวรวม + สรุป ─────
  const t = last + 1;
  const trow = ws.getRow(t);
  trow.getCell(1).value = "รวมทั้งสัญญา";
  ws.mergeCells(t, 1, t, 4);
  const colSum = (i: number, v: Money) => {
    trow.getCell(i).value = { formula: `SUM(${L(i)}${first}:${L(i)}${last})`, result: v.toNumber() };
    trow.getCell(i).numFmt = MONEY;
  };
  columns.forEach((c, i) => colSum(5 + i, sum(rows.map((r) => r.amounts[c.key]))));
  colSum(chargeI, sum(rows.map((r) => r.charge)));
  if (paidI) colSum(paidI, sum(rows.map((r) => r.paid ?? 0)));
  trow.eachCell((c) => {
    c.font = { name: FONT, size: 14, bold: true };
    c.border = { top: { style: "thin" } };
  });

  // ───── ชีตสรุป: ยอดรวม/หลักประกัน/ที่ต้องชำระอ้างสูตรจากชีตตาราง (แก้ B ที่ชีตแรกแล้วตามอัตโนมัติ) ─────
  const total = Number(summary.contractTotal);
  const ref = (cell: string) => `'${TABLE_SHEET}'!${cell}`;
  const totalRef = ref(`${L(chargeI)}${t}`);
  const ss = wb.addWorksheet("สรุป", { views: [{ showGridLines: false }] });
  const nSvc = phases[0]?.byService.length ?? 0;
  const lastCol = Math.max(3, 2 + nSvc);
  ss.getColumn(1).width = 44;
  for (let i = 2; i <= lastCol; i++) ss.getColumn(i).width = 22;
  const put = (cell: string, value: ExcelJS.CellValue, o: { bold?: boolean; size?: number; color?: string; fmt?: string; align?: "left" | "right" | "center" } = {}) => {
    const c = ss.getCell(cell);
    c.value = value;
    c.font = { name: FONT, size: o.size ?? 14, bold: o.bold, color: { argb: o.color ?? INK } };
    if (o.fmt) c.numFmt = o.fmt;
    if (o.align) c.alignment = { horizontal: o.align, vertical: "middle" };
    return c;
  };
  const rule = (row: number, to = lastCol) => {
    for (let i = 1; i <= to; i++) ss.getRow(row).getCell(i).border = { bottom: { style: "thin", color: { argb: LINE } } };
  };
  let r = 1;
  put("A1", "สรุป", { bold: true, size: 22 });
  put("A2", `${meta.companyName} · ${meta.docLabel}`, { size: 13, color: GREY });
  r = 4;
  const kv = (label: string, value: ExcelJS.CellValue, fmt?: string, note?: string) => {
    put(`A${r}`, label);
    put(`B${r}`, value, { bold: true, fmt, align: "right" });
    if (note) put(`C${r}`, note, { size: 12, color: GREY });
    rule(r);
    ss.getRow(r).height = 22;
    r += 1;
  };
  kv("ระยะเวลา", `${fmtSheetDate(summary.start)} – ${fmtSheetDate(summary.end)} (${summary.durationText})`);
  if (phases.length > 1) phases.forEach((p, i) => kv(`ค่าบริการต่อเดือน ระยะที่ ${i + 1} (ไม่รวม VAT)`, Number(p.monthlyTotal), MONEY, p.percentText));
  else kv("ค่าบริการต่อเดือน (ไม่รวม VAT)", Number(summary.monthlyTotal), MONEY, summary.percentText);
  kv("ค่าบริการทั้งสัญญา (ไม่รวม VAT)", { formula: totalRef, result: total }, MONEY);
  kv("หลักประกัน e-LG (10%)", { formula: `ROUNDUP(${totalRef}*0.1,0)`, result: Number(summary.guarantee) }, MONEY);

  const heading = (text: string) => {
    r += 1;
    put(`A${r}`, text, { bold: true, size: 16 });
    r += 1;
  };
  const tableRows = (heads: string[], body: ExcelJS.CellValue[][], moneyFrom = 1) => {
    heads.forEach((h, i) => {
      const c = ss.getRow(r).getCell(i + 1);
      c.value = h;
      c.font = { name: FONT, size: 14, bold: true, color: { argb: INK } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } };
      c.alignment = { horizontal: i === 0 ? "left" : "right" };
    });
    r += 1;
    for (const row of body) {
      row.forEach((v, i) => {
        const c = ss.getRow(r).getCell(i + 1);
        c.value = v;
        c.font = { name: FONT, size: 14, color: { argb: INK } };
        c.alignment = { horizontal: i === 0 ? "left" : "right" };
        if (i >= moneyFrom) c.numFmt = MONEY;
      });
      rule(r, heads.length);
      r += 1;
    }
  };
  const span = (a: string, b: string) => `${fmtSheetDate(a)} – ${fmtSheetDate(b)}`;
  if (oldPhases.length) {
    heading(meta.oldFeeLabel ? `ค่าบริการเดิม (${meta.oldFeeLabel})` : "ค่าบริการเดิม");
    tableRows(["ช่วงวันที่", "ค่าบริการรายเดือน"], oldPhases.map((o) => [span(o.start, o.end), Number(o.monthly)]));
  }
  heading(phases.length > 1 ? "ค่าบริการตามเอกสารนี้ (แยกระยะ)" : "ค่าบริการตามเอกสารนี้");
  tableRows(
    ["ช่วงวันที่", "ค่าบริการรายเดือน", ...(phases[0]?.byService.map((x) => (x.key === "SITE" ? "ค่าอำนวยการสถานที่" : x.label)) ?? [])],
    phases.map((p) => [span(p.start, p.end), Number(p.monthlyTotal), ...p.byService.map((x) => Number(x.amount))]),
  );

  // หลายระยะ: แจกแจงอัตราของแต่ละระยะ (ดึงจากรายการในใบเสนอ)
  if (phases.length > 1) {
    heading("อัตราค่าบริการแยกตามระยะ");
    phases.forEach((ph, i) => {
      put(`A${r}`, `ระยะที่ ${i + 1}  ตั้งแต่ ${fmtSheetDate(ph.start)} ถึง ${fmtSheetDate(ph.end)}`, { bold: true });
      put(`B${r}`, Number(ph.monthlyTotal), { bold: true, fmt: MONEY, align: "right" });
      put(`C${r}`, "บาท/เดือน", { size: 12, color: GREY });
      rule(r);
      r += 1;
      for (const x of ph.byService.filter((y) => y.key !== "ADJUST" || Number(y.amount) !== 0)) {
        put(`A${r}`, `  ${x.label}`);
        put(`B${r}`, Number(x.amount), { fmt: MONEY, align: "right" });
        put(`C${r}`, serviceRateText(x.key, x.rates), { size: 12, color: GREY });
        r += 1;
      }
    });
  }

  // กรอบสรุปการชำระ (เหลืองอ่อนเหมือนหน้าจอ)
  r += 1;
  
  put(`A${r}`, "สรุปการชำระค่าบริการ", { size: 13, color: GREY });
  r += 1;
  const boxLine = (label: string, value: ExcelJS.CellValue, o: { note?: string; bold?: boolean; size?: number } = {}) => {
    put(`A${r}`, label, { bold: o.bold, size: o.size });
    put(`B${r}`, value, { bold: true, fmt: typeof value === "string" ? undefined : MONEY, size: o.size, align: "right" });
    if (o.note) put(`C${r}`, o.note, { size: 12, color: GREY });
    r += 1;
  };
  if (summary.arrearsFrom && summary.arrearsTo) {
    boxLine(`${meta.isAmendment ? "ส่วนต่างย้อนหลัง" : "ค่าบริการย้อนหลัง"} ${fmtSheetMonth(summary.arrearsFrom)} – ${fmtSheetMonth(summary.arrearsTo)}`, Number(summary.arrears), {
      note: meta.isAmendment ? "ค่าใหม่ − ค่าเดิมที่ชำระไว้ ของแต่ละเดือน" : undefined,
    });
    boxLine(`ค่าบริการเดือน ${fmtSheetMonth(months.billingStart)}`, Number(summary.firstMonthCharge));
  }
  if (summary.firstDueByService.length > 1) {
    put(`A${r}`, phases.length > 1 ? `แบ่งยอดนี้ตามสัดส่วนค่าบริการของระยะที่ ${summary.firstDuePhaseNo} (ระยะที่เดือน ${fmtSheetMonth(summary.firstDueMonth!)} ตกอยู่)` : "แบ่งยอดนี้ตามสัดส่วนค่าบริการแต่ละประเภทของใบเสนอ", { size: 12, color: GREY });
    r += 1;
    for (const x of summary.firstDueByService) boxLine(`  ${x.label} · ${x.percent}%`, Number(x.amount));
  }
  boxLine(`ที่ต้องชำระในเดือน ${fmtSheetMonth(months.billingStart)}`, { formula: `MAX(0,${ref("$C$5")})`, result: Number(summary.firstDue ?? 0) }, { bold: true, size: 18 });
  if (summary.nextMonth) {
    put(`A${r}`, `และตั้งแต่เดือน ${fmtSheetMonth(summary.nextMonth)} เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน ${summary.normalMonthly} บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)`, { size: 13 });
    r += 1;
    summary.normalByService.forEach((x, i) => boxLine(`  ${i + 1}. ${x.label}`, Number(x.amount), { note: "บาท/เดือน" }));
  }
  put(`A${r + 1}`, "เดือนเริ่มเรียกเก็บเป็นประมาณการ เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการ", { size: 12, color: GREY });

  // ───── ฟอนต์/ความกว้าง ─────
  for (const a of ["A2", "A3", "A4", "A5", "C3", "C4", "C5"]) ws.getCell(a).font = { name: FONT, size: 14, bold: a.startsWith("C") };
  ws.getColumn(1).width = 16;
  ws.getColumn(2).width = 16;
  ws.getColumn(3).width = 12;
  ws.getColumn(4).width = 14;
  for (let i = 5; i <= carryI; i++) ws.getColumn(i).width = i === noteI ? 24 : 16;
  if (multiPhase) ws.getColumn(phaseI).width = 14;
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "7:7" };
  ws.getRow(7).height = 36;

  return Buffer.from(await wb.xlsx.writeBuffer());
}
