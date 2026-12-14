/**
 * Excel (.xlsx) ตารางคำนวณค่าบริการ — ชีตเดียว
 * เซลล์ป้อน: C3 = เดือนเริ่มเรียกเก็บ (B), C4 = ชำระเดิมไว้ถึงเดือน (P, เฉพาะแก้ไข)
 * ยอดต่อประเภทบริการ/วัน/อัตราเป็นค่า; "ที่ต้องชำระ", ผลต่างสะสม (C5), ยอดยกไป, ผลรวมและหลักประกันเป็นสูตร
 * จึงแก้ B ในไฟล์แล้วคำนวณใหม่ได้ (สูตรมีค่าที่คำนวณแล้วแนบไว้ด้วย โปรแกรมที่ไม่คำนวณซ้ำก็เห็นตัวเลขถูก)
 * P ลดลงได้ในไฟล์ (แถวที่ชำระไว้จะเป็น 0) แต่เพิ่มเกินที่ส่งออกไม่ได้ — ให้ส่งออกใหม่จากระบบ
 */
import "server-only";
import ExcelJS from "exceljs";
import { D, sum, type Money, type YearMonth } from "@/lib/billing";
import { fmtSheetDate, fmtSheetMonth, type SheetResult } from "./billing-sheet";

const FONT = "TH Sarabun New";
const MONEY = "#,##0.00";
const GREY = "FF6B7280";
const HEAD_FILL = "FFF7F4FC";
const B_FILL = "FFF1EBFA";

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export async function billingSheetXlsx(
  meta: { companyName: string; docLabel: string; isAmendment: boolean },
  sheet: Extract<SheetResult, { ok: true }>,
  months: { billingStart: YearMonth; paidThrough: YearMonth | null },
): Promise<Buffer> {
  const { columns, rows, summary } = sheet;
  const wb = new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  const ws = wb.addWorksheet("ตารางคำนวณค่าบริการ", { views: [{ state: "frozen", ySplit: 7 }] });

  const nS = columns.length;
  const chargeI = 5 + nS;
  const paidI = meta.isAmendment ? chargeI + 1 : null;
  const dueI = (paidI ?? chargeI) + 1;
  const noteI = dueI + 1;
  const carryI = noteI + 1;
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
  ws.getCell("C3").numFmt = "mmm yyyy";
  if (meta.isAmendment) {
    ws.getCell("A4").value = "ชำระเดิมไว้ถึงเดือน (P)";
    const p = months.paidThrough ?? rows.find((r) => r.paid !== null && r.month < months.billingStart)?.month;
    if (p) ws.getCell("C4").value = utc(`${p}-01`);
    ws.getCell("C4").numFmt = "mmm yyyy";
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
    row.getCell(1).numFmt = row.getCell(2).numFmt = "d mmm yyyy";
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

  const total = Number(summary.contractTotal);
  const totalRef = `${L(chargeI)}${t}`;
  const lines: [string, ExcelJS.CellValue, string?][] = [
    ["ระยะเวลา", `${fmtSheetDate(summary.start)} – ${fmtSheetDate(summary.end)} (${summary.durationText})`],
    ["ค่าบริการต่อเดือน (ไม่รวม VAT)", Number(summary.monthlyTotal), columns.map((c) => `${c.label} ${summary.percent[c.key]}%`).join(" · ")],
    ["ค่าบริการทั้งสัญญา (ไม่รวม VAT)", { formula: totalRef, result: total }],
    ["หลักประกัน e-LG (10%)", { formula: `ROUNDUP(${totalRef}*0.1,0)`, result: Number(summary.guarantee) }, "คิดจากค่าบริการของเอกสารฉบับนี้เท่านั้น"],
    [`ที่ต้องชำระในเดือนเริ่มเรียกเก็บ (${fmtSheetMonth(months.billingStart)})`, { formula: "MAX(0,$C$5)", result: Number(summary.firstDue ?? 0) }, "แก้เดือน B ได้ที่ช่อง C3"],
    ...(summary.nextMonth ? ([[`ตั้งแต่เดือนถัดไป เดือนละ`, Number(summary.normalMonthly)]] as [string, ExcelJS.CellValue][]) : []),
  ];
  lines.forEach(([label, value, note], k) => {
    const r = ws.getRow(t + 2 + k);
    r.getCell(1).value = label;
    ws.mergeCells(r.number, 1, r.number, 4);
    r.getCell(5).value = value;
    if (typeof value !== "string") r.getCell(5).numFmt = MONEY;
    if (note) {
      r.getCell(6).value = note;
      r.getCell(6).font = { name: FONT, size: 12, italic: true, color: { argb: GREY } };
    }
    r.getCell(1).font = { name: FONT, size: 14 };
    r.getCell(5).font = { name: FONT, size: 14, bold: true };
  });

  // ───── ฟอนต์/ความกว้าง ─────
  for (const a of ["A2", "A3", "A4", "A5", "C3", "C4", "C5"]) ws.getCell(a).font = { name: FONT, size: 14, bold: a.startsWith("C") };
  ws.getColumn(1).width = 16;
  ws.getColumn(2).width = 16;
  ws.getColumn(3).width = 12;
  ws.getColumn(4).width = 14;
  for (let i = 5; i <= carryI; i++) ws.getColumn(i).width = i === noteI ? 24 : 16;
  ws.getRow(7).height = 36;

  return Buffer.from(await wb.xlsx.writeBuffer());
}
