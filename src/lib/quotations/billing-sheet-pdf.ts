/**
 * PDF ตารางคำนวณค่าบริการ (pdfmake ฝั่งเซิร์ฟเวอร์) — A4 แนวตั้ง ตามรูปแบบเอกสารที่แผนกใช้แนบสัญญา
 * หน้า 1 = ตารางแสดงการคำนวณค่าบริการ (ระยะที่ n · คอลัมน์ "ที่ต้องชำระ" = ส่วนต่างรายเดือนก่อนเดือนเริ่มเก็บ
 *          → ยอดรวมในแถวเดือนเริ่มเก็บ → ยอดปกติ)
 * หน้า 2 = ค่าบริการเดิม/ใหม่แยกระยะ · ค่าบริการทั้งสัญญา · หลักประกัน · ส่วนที่ต้องชำระในเดือน · สรุปข้อ 1–5
 * ฟอนต์ฝังจาก src/lib/quotations/fonts เหมือน pdf.ts (ตั้งซ้ำที่นี่เพื่อไม่แตะ quotationPdf)
 */
import "server-only";
import path from "node:path";
import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { formatBaht } from "@/lib/billing";
import { fmtSheetDate, fmtSheetMonth, type SheetResult } from "./billing-sheet";
import { thaiBreaks as wrap } from "./document";

const FONT_DIR = path.join(process.cwd(), "src/lib/quotations/fonts");
const regular = path.join(FONT_DIR, "THSarabunNew.ttf");
const bold = path.join(FONT_DIR, "THSarabunNew-Bold.ttf");
pdfmake.setFonts({ Sarabun: { normal: regular, bold, italics: regular, bolditalics: bold } });
(pdfmake as unknown as { setUrlAccessPolicy?: (f: () => boolean) => void }).setUrlAccessPolicy?.(() => false);

// สีตามแบบเอกสารตัวอย่างของแผนก (เอกสารส่งออก ไม่ใช่หน้าจอ)
const CREAM = "#fdf1c9"; // วันเริ่ม/วันสิ้นสุดของเอกสาร
const GRAY = "#eeeeee"; // ช่อง "ที่ต้องชำระ" ของเดือนที่ทบรวม
const GRID = "#d0d0d0";
const OLD_DATE = "#cfe2f3"; // วันที่ของค่าบริการเดิม
const NEW_DATE = "#f4cccc"; // วันที่ของเอกสารนี้
const RED = "#ff0000";
const PURPLE = "#9900ff";
const GREEN = "#00ff00";
const MUTED = "#6b7280";
const VAT = "บาท (ไม่รวมภาษีมูลค่าเพิ่ม)";

/** ชื่อรายการค่าบริการตามแบบเอกสาร (ค่าบริการ Dark Fiber / ค่าบริการ Bandwidth / ค่าอำนวยการสถานที่) */
const itemLabel = (key: string, label: string) => (key === "SITE" ? "ค่าอำนวยการสถานที่" : key === "ADJUST" ? label : `ค่าบริการ ${label}`);

export function billingSheetPdf(meta: { companyName: string; docLabel: string }, sheet: Extract<SheetResult, { ok: true }>): Promise<Buffer> {
  const { columns, rows, summary, phases, oldPhases } = sheet;
  const hasPaid = rows.some((r) => r.paid !== null);
  const bMonth = summary.firstDueMonth;
  const multi = phases.length > 1;

  const th = (text: string): TableCell => ({ text, alignment: "center", bold: true, verticalAlignment: "middle" }) as TableCell;
  const num = (text: string, extra: Partial<TableCell> = {}): TableCell => ({ text, alignment: "right", ...extra }) as TableCell;

  // ───────── หน้า 1: ตารางรายเดือน ─────────
  const phaseOf = (from: string) => Math.max(0, phases.findIndex((p) => from >= p.start && from <= p.end));
  const phaseIdx = rows.map((r) => phaseOf(r.from));
  const head: TableCell[] = [
    th(""),
    th("วันเริ่มต้น"),
    th("วันสิ้นสุด"),
    th("จำนวนวัน"),
    th("จำนวนวันในเดือน"),
    ...columns.map((c) => th(c.label)),
    ...(hasPaid ? [th("ชำระไว้")] : []),
    th("ที่ต้องชำระ"),
    { text: "", border: [false, false, false, false] } as TableCell,
  ];
  const last = rows.length - 1;
  const body: TableCell[][] = rows.map((r, i) => {
    const isB = r.month === bMonth;
    const before = bMonth !== null && r.month < bMonth;
    const strong = isB ? { bold: true } : {};
    const edge = { fillColor: CREAM, bold: true };
    // ก่อนเดือน B = ส่วนต่างของเดือน (ทบรวม) · เดือน B = ยอดรวม · หลัง B = ยอดปกติ
    const dueText = before ? (r.diff === null ? "" : formatBaht(r.diff)) : r.due === null ? "" : r.note ? `ยกเว้น${r.note === "OFFSET" ? " (หักลบ)" : ""}` : formatBaht(r.due);
    return [
      { text: i === 0 || phaseIdx[i] !== phaseIdx[i - 1] ? `ระยะที่ ${phaseIdx[i] + 1}` : "", fontSize: 12 },
      { text: fmtSheetDate(r.from), alignment: "center", ...(i === 0 ? edge : strong) },
      { text: fmtSheetDate(r.to), alignment: "center", ...(i === last ? edge : strong) },
      num(String(r.days), { alignment: "center", ...strong }),
      num(String(r.daysInMonth), { alignment: "center", ...strong }),
      ...columns.map((c) => num(formatBaht(r.amounts[c.key]), strong)),
      ...(hasPaid ? [num(r.paid ? formatBaht(r.paid) : "", { alignment: "center", ...strong })] : []),
      num(dueText, { ...(before ? { fillColor: GRAY } : {}), ...strong }),
      { text: isB && summary.arrearsFrom ? wrap("*รวมส่วนที่ยังไม่ชำระ") : "", fontSize: 10, border: [false, false, false, false], margin: [3, 2, 0, 0] } as TableCell,
    ] as TableCell[];
  });
  const widths = [28, 56, 56, 38, 42, ...columns.map(() => "*"), ...(hasPaid ? ["*"] : []), "*", 70];
  const lastCol = widths.length;
  // เส้นหนาใต้หัวตารางและคั่นระหว่างระยะ (i = เส้นเหนือแถวตาราง i; แถวข้อมูล k อยู่ที่ i = k + 1)
  const thick = (i: number) => i === 1 || (i >= 2 && i <= rows.length && phaseIdx[i - 1] !== phaseIdx[i - 2]);
  const table: Content = {
    table: { headerRows: 1, dontBreakRows: true, widths, body: [head, ...body] },
    layout: {
      hLineWidth: (i: number) => (thick(i) ? 1.2 : 0.4),
      vLineWidth: (i: number) => (i === 0 || i === lastCol ? 0 : 0.4),
      hLineColor: (i: number) => (thick(i) ? "#000000" : GRID),
      vLineColor: () => GRID,
      paddingLeft: () => 2,
      paddingRight: () => 2,
      paddingTop: () => 1.5,
      paddingBottom: () => 1.5,
    },
    fontSize: 12,
  };

  // ───────── หน้า 2: แจกแจงระยะ + สรุป ─────────
  const rule = (w = 1, color = "#000000"): Content => ({ canvas: [{ type: "line", x1: 0, y1: 0, x2: 539, y2: 0, lineWidth: w, lineColor: color }], margin: [0, 1, 0, 1] });
  const box = (text: string, width: number, fill: string | undefined, lineColor: string, textColor?: string, alignment: "center" | "right" = "center"): Content => ({
    table: { widths: [width], body: [[{ text, bold: true, alignment, color: textColor, ...(fill ? { fillColor: fill } : {}) }]] },
    layout: { hLineWidth: () => 1.4, vLineWidth: () => 1.4, hLineColor: () => lineColor, vLineColor: () => lineColor, paddingTop: () => 1, paddingBottom: () => 1 },
  });
  const rangeRow = (label: string, start: string, end: string, fill: string): Content => ({
    columns: [
      { text: wrap(label), width: 190, bold: true },
      { text: "เริ่มต้น", width: 42, alignment: "center" },
      { ...(box(fmtSheetDate(start), 86, fill, RED) as object), width: 90 } as Content,
      { text: "ถึง", width: 30, alignment: "center" },
      { ...(box(fmtSheetDate(end), 86, fill, RED) as object), width: 90 } as Content,
    ],
    margin: [0, 2, 0, 0],
  });
  const moneyRow = (label: string, amount: string, opts: { bold?: boolean; color?: string; indent?: boolean; unit?: string } = {}): Content => ({
    columns: [
      { text: wrap(label), width: "*", bold: opts.bold, color: opts.color, margin: [opts.indent ? 6 : 0, 0, 0, 0] },
      { text: amount, width: 90, alignment: "right", bold: opts.bold, color: opts.color },
      { text: opts.unit ?? VAT, width: 140, margin: [6, 0, 0, 0], bold: opts.bold },
    ],
    margin: [0, 0.5, 0, 0.5],
  });

  const oldBlocks: Content[] = oldPhases.flatMap((o, i): Content[] => [
    rule(0.8),
    rangeRow(`ค่าบริการเดิม (ระยะที่ ${i + 1})`, o.start, o.end, OLD_DATE),
    rule(0.5, GRID),
    moneyRow("ค่าบริการรายเดือนรวมทั้งสิ้น", formatBaht(o.monthly), { bold: true }),
    { text: "", margin: [0, 3, 0, 0] },
  ]);
  const newBlocks: Content[] = phases.flatMap((p, i): Content[] => [
    rule(0.8),
    rangeRow(`${meta.docLabel}${multi ? ` (ระยะที่ ${i + 1})` : ""}`, p.start, p.end, NEW_DATE),
    rule(0.5, GRID),
    moneyRow("ค่าบริการรายเดือนรวมทั้งสิ้น", formatBaht(p.monthlyTotal), { bold: true }),
    ...p.byService.map((s) => moneyRow(`- ${itemLabel(s.key, s.label)}`, formatBaht(s.amount))),
    { text: "", margin: [0, 3, 0, 0] },
  ]);

  const firstDueRow = rows.find((r) => r.month === bMonth);
  const sl = (parts: Content[]): Content => ({ columns: parts, margin: [0, 1.5, 0, 1.5] });
  const v = (text: string, width: number | "*" = "*", extra: object = {}): Content => ({ text, width, bold: true, ...extra }) as Content;
  const t = (text: string, width: number | "*" = "*", extra: object = {}): Content => ({ text, width, ...extra }) as Content;
  const phaseLine = (i: number): Content =>
    sl([
      t(multi ? `${i === 0 ? "2. " : "    "}ค่าบริการรายเดือน ระยะที่ ${i + 1} ตั้งแต่วันที่` : "2. ค่าบริการรายเดือน ตั้งแต่วันที่", 200),
      v(fmtSheetDate(phases[i].start), 70, { alignment: "center" }),
      t("ถึง", 24, { alignment: "center" }),
      v(fmtSheetDate(phases[i].end), 70, { alignment: "center" }),
      t("เท่ากับ", 40, { alignment: "right" }),
      v(formatBaht(phases[i].monthlyTotal), 70, { alignment: "right" }),
      t("บาท/เดือน", "*", { margin: [4, 0, 0, 0] }),
    ]);
  const summaryBox: Content = {
    table: {
      widths: [539],
      body: [
        [
          {
            stack: [
              t("สรุปเป็นประเด็นได้ดังนี้"),
              sl([
                t("1. เอกสารฉบับนี้มีผลบังคับใช้ ตั้งแต่วันที่", 210),
                v(fmtSheetDate(summary.start), 70, { alignment: "center" }),
                t("ถึงวันที่", 40, { alignment: "center" }),
                v(fmtSheetDate(summary.end), 70, { alignment: "center" }),
                t(`(เป็นระยะเวลาทั้งสิ้น ${summary.durationText})`, "*", { margin: [6, 0, 0, 0], bold: true }),
              ]),
              ...phases.map((_, i) => phaseLine(i)),
              sl([t("3. ค่าบริการทั้งสัญญาเท่ากับ", 200), v(formatBaht(summary.contractTotal), 90, { alignment: "right", color: PURPLE }), t(VAT, "*", { margin: [6, 0, 0, 0] })]),
              sl([
                t("4. บริษัทต้องวางหลักประกันการปฏิบัติตามสัญญา รูปแบบ e-LG วงเงิน 10% ของค่าบริการทั้งสัญญา เท่ากับ", "*"),
                v(formatBaht(summary.guarantee), 70, { alignment: "right", color: PURPLE }),
                t("บาท", 28, { margin: [6, 0, 0, 0] }),
              ]),
              sl([
                t("5. บริษัทจะเริ่มชำระค่าบริการรายเดือน ในเดือน", 215),
                v(bMonth ? fmtSheetMonth(bMonth) : "", 60, { alignment: "center", color: RED }),
                t("เท่ากับ", 40, { alignment: "center" }),
                v(formatBaht(summary.firstDue ?? 0), 70, { alignment: "right", color: RED }),
                t(firstDueRow?.note === "EXEMPT" ? "บาท (ยกเว้น ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป)" : VAT, "*", { margin: [6, 0, 0, 0] }),
              ]),
              ...(summary.nextMonth
                ? [
                    sl([
                      t("และตั้งแต่เดือน", 62),
                      v(fmtSheetMonth(summary.nextMonth), 56, { alignment: "center" }),
                      t("เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน", 215),
                      v(formatBaht(summary.normalMonthly), 64, { alignment: "right" }),
                      t("บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)", "*", { margin: [5, 0, 0, 0] }),
                    ]),
                  ]
                : []),
            ],
            margin: [2, 1, 2, 1],
          },
        ],
      ],
    },
    layout: { hLineWidth: () => 1.2, vLineWidth: () => 1.2 },
    fontSize: 13,
  };

  const content: Content[] = [
    { text: "ตารางแสดงการคำนวณค่าบริการ", bold: true, fontSize: 18, margin: [0, 0, 0, 4] },
    table,
    { text: wrap(meta.docLabel), fontSize: 15, pageBreak: "before" },
    {
      columns: [
        { text: "ตารางการคำนวณค่าบริการเส้นใยแก้วนำแสง", bold: true, width: "*" },
        { text: wrap(meta.companyName), bold: true, alignment: "center", width: 250, background: GREEN } as Content,
      ],
      margin: [0, 1, 0, 8],
    },
    ...oldBlocks,
    ...newBlocks,
    rule(1),
    moneyRow("ค่าบริการทั้งสัญญา", formatBaht(summary.contractTotal), { color: PURPLE, bold: true }),
    moneyRow("หลักประกันการปฏิบัติตามสัญญา 10% ของค่าบริการทั้งสัญญา", formatBaht(summary.guarantee), { color: PURPLE, bold: true, unit: "บาท" }),
    { text: "", margin: [0, 4, 0, 0] },
    {
      columns: [
        { text: "ส่วนที่ต้องชำระในเดือน", width: 150, bold: true, color: RED },
        { ...(box(bMonth ? fmtSheetMonth(bMonth) : "", 116, undefined, PURPLE, RED) as object), width: 120 } as Content,
        { text: "", width: 8 },
        { ...(box(formatBaht(summary.firstDue ?? 0), 86, undefined, PURPLE, RED, "right") as object), width: 90 } as Content,
        { text: VAT, width: "*", margin: [6, 0, 0, 0] },
      ],
      margin: [0, 0, 0, 8],
    },
    summaryBox,
    {
      text: wrap("หมายเหตุ: เดือนเริ่มเรียกเก็บเป็นประมาณการ เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการ"),
      color: MUTED,
      fontSize: 13,
      margin: [0, 8, 0, 0],
    },
    ...sheet.warnings.map((w): Content => ({ text: wrap(w), color: MUTED, fontSize: 13 })),
  ];

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [28, 32, 28, 32],
    defaultStyle: { font: "Sarabun", fontSize: 15, lineHeight: 1.0 },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
