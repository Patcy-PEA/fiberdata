/**
 * PDF ตารางคำนวณค่าบริการ (pdfmake ฝั่งเซิร์ฟเวอร์) — A4 แนวนอน
 * หน้าแรก = ตารางรายเดือน (ตัดหน้าเองเมื่อยาว หัวตารางซ้ำ) · หน้าสุดท้าย = สรุปข้อ 1–5
 * ฟอนต์ฝังจาก src/lib/quotations/fonts เหมือน pdf.ts (ตั้งซ้ำที่นี่เพื่อไม่แตะ quotationPdf)
 */
import "server-only";
import path from "node:path";
import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { formatBaht, sum } from "@/lib/billing";
import { fmtSheetDate, fmtSheetMonth, type SheetResult } from "./billing-sheet";
import { thaiBreaks as wrap } from "./document";

const FONT_DIR = path.join(process.cwd(), "src/lib/quotations/fonts");
const regular = path.join(FONT_DIR, "THSarabunNew.ttf");
const bold = path.join(FONT_DIR, "THSarabunNew-Bold.ttf");
pdfmake.setFonts({ Sarabun: { normal: regular, bold, italics: regular, bolditalics: bold } });
(pdfmake as unknown as { setUrlAccessPolicy?: (f: () => boolean) => void }).setUrlAccessPolicy?.(() => false);

// สีตาม token ใน globals.css (--fd-accent-tint-soft, --fd-text-muted)
const HIGHLIGHT = "#fdf1c9";
const MUTED = "#6b7280";

export function billingSheetPdf(meta: { companyName: string; docLabel: string }, sheet: Extract<SheetResult, { ok: true }>): Promise<Buffer> {
  const { columns, rows, summary } = sheet;
  const hasPaid = rows.some((r) => r.paid !== null);
  const th = (text: string): TableCell => ({ text, alignment: "center", bold: true, verticalAlignment: "middle" }) as TableCell;
  const num = (text: string, extra: Partial<TableCell> = {}): TableCell => ({ text, alignment: "right", ...extra }) as TableCell;

  const head: TableCell[] = [th("วันเริ่มต้น"), th("วันสิ้นสุด"), th("จำนวนวัน"), th("จำนวนวันในเดือน"), ...columns.map((c) => th(c.label)), ...(hasPaid ? [th("ชำระไว้")] : []), th(hasPaid ? "ส่วนต่าง" : "ทบเข้ายอดเดือนเริ่มเก็บ"), th("ที่ต้องชำระ")];
  const body: TableCell[][] = rows.map((r) => {
    const fill = r.month === summary.firstDueMonth ? { fillColor: HIGHLIGHT, bold: true } : {};
    const due = r.due === null ? "" : r.note ? `ยกเว้น${r.note === "OFFSET" ? " (หักลบ)" : ""}` : formatBaht(r.due);
    return [
      { text: fmtSheetDate(r.from), ...fill },
      { text: fmtSheetDate(r.to), ...fill },
      num(String(r.days), fill),
      num(String(r.daysInMonth), fill),
      ...columns.map((c) => num(formatBaht(r.amounts[c.key]), fill)),
      ...(hasPaid ? [num(r.paid ? formatBaht(r.paid) : "", fill)] : []),
      num(r.diff === null ? "" : formatBaht(r.diff), fill),
      num(due, fill),
    ] as TableCell[];
  });
  const totalRow: TableCell[] = [
    { text: "รวมทั้งสัญญา", bold: true, colSpan: 4, alignment: "center" } as TableCell,
    {},
    {},
    {},
    ...columns.map((c) => num(formatBaht(sum(rows.map((r) => r.amounts[c.key]))), { bold: true })),
    ...(hasPaid ? [num(formatBaht(sum(rows.map((r) => r.paid ?? 0))), { bold: true })] : []),
    num("", { bold: true }),
    num("", { bold: true }),
  ];

  const line = (label: string, value: string, extra?: string): Content => ({
    columns: [
      { text: label, width: 250 },
      { text: [{ text: value, bold: true }, extra ? { text: `  ${extra}`, color: MUTED } : ""], width: "*" },
    ],
    margin: [0, 2, 0, 2],
  });
  const firstDueRow = rows.find((r) => r.month === summary.firstDueMonth);
  const content: Content[] = [
    { text: "ตารางคำนวณค่าบริการ", bold: true, fontSize: 22 },
    { text: wrap(`${meta.companyName} · ${meta.docLabel}`), margin: [0, 0, 0, 8] },
    {
      table: { headerRows: 1, dontBreakRows: true, widths: [64, 64, 38, 52, ...columns.map(() => "*"), ...(hasPaid ? ["*"] : []), "*", "*"], body: [head, ...body, totalRow] },
      layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingLeft: () => 4, paddingRight: () => 4, paddingTop: () => 1.5, paddingBottom: () => 1.5 },
      fontSize: 13,
    },
    { text: "สรุป", bold: true, fontSize: 20, pageBreak: "before", margin: [0, 0, 0, 6] },
    { text: wrap(`${meta.companyName} · ${meta.docLabel}`), margin: [0, 0, 0, 8] },
    line("1. ระยะเวลา", `${fmtSheetDate(summary.start)} – ${fmtSheetDate(summary.end)}`, `(${summary.durationText})`),
    line("2. ค่าบริการต่อเดือน (ไม่รวม VAT)", `${formatBaht(summary.monthlyTotal)} บาท`, columns.map((c) => `${c.label} ${summary.percent[c.key]}%`).join(" · ")),
    line("3. ค่าบริการทั้งสัญญา", `${formatBaht(summary.contractTotal)} บาท`),
    line("4. หลักประกัน e-LG (10%)", `${formatBaht(summary.guarantee)} บาท`, "คิดจากค่าบริการของเอกสารฉบับนี้เท่านั้น"),
    line(
      `5. ที่ต้องชำระในเดือน ${fmtSheetMonth(summary.firstDueMonth!)}`,
      `${formatBaht(summary.firstDue ?? 0)} บาท`,
      firstDueRow?.note === "EXEMPT" ? "ยกเว้น — ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป" : undefined,
    ),
    ...(summary.arrearsFrom && summary.arrearsTo
      ? [
          line(
            `      ${hasPaid ? "ส่วนต่างย้อนหลัง" : "ค่าบริการย้อนหลัง"} ${fmtSheetMonth(summary.arrearsFrom)} – ${fmtSheetMonth(summary.arrearsTo)}`,
            `${formatBaht(summary.arrears)} บาท`,
            hasPaid ? "(ค่าใหม่ − ค่าเดิมที่ชำระไว้)" : undefined,
          ),
          line(`      ค่าบริการเดือน ${fmtSheetMonth(summary.firstDueMonth!)}`, `${formatBaht(summary.firstMonthCharge)} บาท`),
        ]
      : []),
    ...summary.firstDueByService.map((s) => line(`      ${s.label} (${s.percent}%)`, `${formatBaht(s.amount)} บาท`)),
    ...(summary.nextMonth
      ? [
          {
            text: wrap(`และตั้งแต่เดือน ${fmtSheetMonth(summary.nextMonth)} เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน ${formatBaht(summary.normalMonthly)} บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)`),
            margin: [0, 4, 0, 0],
          } as Content,
        ]
      : []),
    {
      text: wrap("หมายเหตุ: เดือนเริ่มเรียกเก็บเป็นประมาณการ เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการ ตัวเลขจะเปลี่ยนตามเดือนที่เริ่มเรียกเก็บจริง"),
      color: MUTED,
      fontSize: 14,
      margin: [0, 12, 0, 0],
    },
    ...sheet.warnings.map((w): Content => ({ text: wrap(w), color: MUTED, fontSize: 14 })),
  ];

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [36, 36, 36, 36],
    defaultStyle: { font: "Sarabun", fontSize: 16, lineHeight: 1.04 },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
