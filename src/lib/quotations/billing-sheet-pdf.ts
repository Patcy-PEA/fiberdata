/**
 * PDF ตารางคำนวณค่าบริการ (pdfmake ฝั่งเซิร์ฟเวอร์) — A4 แนวตั้ง แยกเป็น 2 ส่วน
 * ส่วนที่ 1 = ตารางรายเดือน (ระยะที่ n · ก่อนเดือน B "ที่ต้องชำระ" = ส่วนต่างรายเดือน · แถว B = ยอดรวม · หลัง B = ยอดปกติ)
 * ส่วนที่ 2 (หน้าใหม่) = สรุป: ระยะเวลา/ค่าบริการ/หลักประกัน · ค่าบริการเดิมและตามเอกสารแยกระยะ · กล่องสรุปการชำระ
 *   โทนเดียวกับหน้าจอ (หมึกกรมท่า + เหลืองอ่อน) ไม่ใช้สีสัน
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

// โทนเดียวกับหน้าจอ: หมึกกรมท่า + เหลืองอ่อน (เอกสารส่งออก ไม่ใช่หน้าจอ จึงใช้ค่าตรงแทน token)
const INK = "#1b2a41";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const HEAD = "#f7f4fc";
const CREAM = "#fdf1c9";
const CREAM_EDGE = "#e8cf7a";
const GRAY = "#f1f1f1";
const VAT = "บาท";

/** ชื่อคอลัมน์ประเภทบริการในตารางสรุป (ค่าบริการ Dark Fiber / ค่าบริการ Bandwidth / ค่าอำนวยการสถานที่) */
const itemLabel = (key: string, label: string) => (key === "SITE" ? "ค่าอำนวยการสถานที่" : key === "ADJUST" ? label : label);

export function billingSheetPdf(meta: { companyName: string; docLabel: string }, sheet: Extract<SheetResult, { ok: true }>): Promise<Buffer> {
  const { columns, rows, summary, phases, oldPhases } = sheet;
  const hasPaid = rows.some((r) => r.paid !== null);
  const bMonth = summary.firstDueMonth;
  const multi = phases.length > 1;
  const baht = (v: string | number) => `${formatBaht(v)} ${VAT}`;

  const th = (text: string): TableCell => ({ text, alignment: "center", bold: true, verticalAlignment: "middle", fillColor: HEAD }) as TableCell;
  const num = (text: string, extra: Partial<TableCell> = {}): TableCell => ({ text, alignment: "right", ...extra }) as TableCell;

  // ───────── ส่วนที่ 1: ตารางรายเดือน ─────────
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
  ];
  const body: TableCell[][] = rows.map((r, i) => {
    const isB = r.month === bMonth;
    const before = bMonth !== null && r.month < bMonth;
    const strong = isB ? { bold: true, fillColor: CREAM } : {};
    // ก่อนเดือน B = ส่วนต่างของเดือน (ทบรวม) · เดือน B = ยอดรวม · หลัง B = ยอดปกติ
    const dueText = before ? (r.diff === null ? "" : formatBaht(r.diff)) : r.due === null ? "" : r.note ? `ยกเว้น${r.note === "OFFSET" ? " (หักลบ)" : ""}` : formatBaht(r.due);
    return [
      { text: i === 0 || phaseIdx[i] !== phaseIdx[i - 1] ? `ระยะที่ ${phaseIdx[i] + 1}` : "", fontSize: 11, color: MUTED, ...(isB ? { fillColor: CREAM } : {}) },
      { text: fmtSheetDate(r.from), alignment: "center", ...strong },
      { text: fmtSheetDate(r.to), alignment: "center", ...strong },
      num(String(r.days), { alignment: "center", ...strong }),
      num(String(r.daysInMonth), { alignment: "center", ...strong }),
      ...columns.map((c) => num(formatBaht(r.amounts[c.key]), strong)),
      ...(hasPaid ? [num(r.paid ? formatBaht(r.paid) : "", strong)] : []),
      num(dueText, before ? { fillColor: GRAY } : strong),
    ] as TableCell[];
  });
  const widths = [34, 56, 56, 38, 44, ...columns.map(() => "*"), ...(hasPaid ? ["*"] : []), "*"];
  const thick = (i: number) => i === 1 || (i >= 2 && i <= rows.length && phaseIdx[i - 1] !== phaseIdx[i - 2]);
  const table: Content = {
    table: { headerRows: 1, dontBreakRows: true, widths, body: [head, ...body] },
    layout: {
      hLineWidth: (i: number) => (thick(i) ? 1 : 0.4),
      vLineWidth: () => 0,
      hLineColor: (i: number) => (thick(i) ? INK : LINE),
      paddingLeft: () => 3,
      paddingRight: () => 3,
      paddingTop: () => 1.4,
      paddingBottom: () => 1.4,
    },
    fontSize: 12,
  };

  // ───────── ส่วนที่ 2: สรุป ─────────
  const kv = (label: string, value: string, sub?: string, w = 539): Content => ({
    stack: [
      {
        columns: [
          { text: label, width: "*" },
          { text: value, width: "auto", bold: true, alignment: "right" },
        ],
      },
      ...(sub ? [{ text: sub, color: MUTED, fontSize: 12, alignment: "right" as const }] : []),
      { canvas: [{ type: "line" as const, x1: 0, y1: 0, x2: w, y2: 0, lineWidth: 0.5, lineColor: LINE }], margin: [0, 4, 0, 0] as [number, number, number, number] },
    ],
    margin: [0, 5, 0, 0],
  });
  const section = (text: string): Content => ({ text, bold: true, fontSize: 17, margin: [0, 14, 0, 2] });
  const range = (a: string, b: string) => `${fmtSheetDate(a)} – ${fmtSheetDate(b)}`;

  // ค่าบริการรายเดือนแยกระยะ (ค่าเดิม = ยอดรวมอย่างเดียว · ตามเอกสาร = แยกประเภทบริการ)
  const miniTable = (headers: string[], bodyRows: string[][]): Content => ({
    table: {
      headerRows: 1,
      widths: ["*", ...headers.slice(1).map(() => "auto" as const)],
      body: [headers.map((h, i) => ({ text: h, bold: true, fillColor: HEAD, alignment: i === 0 ? "left" : "right" }) as TableCell), ...bodyRows.map((r) => r.map((c, i) => ({ text: c, alignment: i === 0 ? "left" : "right", bold: i === 1 }) as TableCell))],
    },
    layout: { hLineWidth: () => 0.4, vLineWidth: () => 0, hLineColor: () => LINE, paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 2.5, paddingBottom: () => 2.5 },
    margin: [0, 4, 0, 0],
  });

  const firstDueRow = rows.find((r) => r.month === bMonth);
  const split = summary.firstDueByService;
  const payBox: Content = {
    table: {
      widths: [531],
      body: [
        [
          {
            fillColor: CREAM,
            margin: [14, 10, 14, 10],
            stack: [
              { text: "สรุปการชำระค่าบริการ", color: MUTED, fontSize: 13 },
              ...(summary.arrearsFrom && summary.arrearsTo
                ? [
                    kv(`${hasPaid ? "ส่วนต่างย้อนหลัง" : "ค่าบริการย้อนหลัง"} ${fmtSheetMonth(summary.arrearsFrom)} – ${fmtSheetMonth(summary.arrearsTo)}`, baht(summary.arrears), hasPaid ? "ค่าใหม่ − ค่าเดิมที่ชำระไว้ ของแต่ละเดือน" : undefined, 503),
                    kv(`ค่าบริการเดือน ${fmtSheetMonth(bMonth!)}`, baht(summary.firstMonthCharge), undefined, 503),
                  ]
                : []),
              ...(split.length > 1
                ? [
                    { text: "แบ่งยอดนี้ตามสัดส่วนค่าบริการแต่ละประเภทของใบเสนอ", color: MUTED, fontSize: 12, margin: [0, 8, 0, 3] } as Content,
                    {
                      columns: split.map((x) => ({
                        width: "*",
                        stack: [
                          { text: `${x.label} · ${x.percent}%`, color: MUTED, fontSize: 12 },
                          { text: baht(x.amount), bold: true },
                        ],
                        margin: [0, 0, 8, 0],
                      })),
                    } as Content,
                  ]
                : []),
              { canvas: [{ type: "line", x1: 0, y1: 0, x2: 503, y2: 0, lineWidth: 0.8, lineColor: CREAM_EDGE }], margin: [0, 8, 0, 6] },
              {
                columns: [
                  { text: `ที่ต้องชำระในเดือน ${fmtSheetMonth(bMonth!)}`, bold: true, width: "*", margin: [0, 6, 0, 0] },
                  { text: baht(summary.firstDue ?? 0), bold: true, fontSize: 22, width: "auto", alignment: "right" },
                ],
              },
              ...(firstDueRow?.note === "EXEMPT" ? [{ text: "ยกเว้น — ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป", color: MUTED, fontSize: 12, alignment: "right" } as Content] : []),
              ...(summary.nextMonth
                ? [{ text: wrap(`และตั้งแต่เดือน ${fmtSheetMonth(summary.nextMonth)} เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน ${formatBaht(summary.normalMonthly)} บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)`), fontSize: 13, margin: [0, 8, 0, 0] } as Content]
                : []),
            ],
          },
        ],
      ],
    },
    layout: { hLineWidth: () => 0.8, vLineWidth: () => 0.8, hLineColor: () => CREAM_EDGE, vLineColor: () => CREAM_EDGE },
    margin: [0, 14, 0, 0],
  };

  const content: Content[] = [
    { text: "ตารางแสดงการคำนวณค่าบริการ", bold: true, fontSize: 18 },
    { text: wrap(`${meta.companyName} · ${meta.docLabel}`), color: MUTED, fontSize: 13, margin: [0, 0, 0, 6] },
    table,
    { text: "สรุป", bold: true, fontSize: 22, pageBreak: "before" },
    { text: wrap(`${meta.companyName} · ${meta.docLabel}`), color: MUTED, fontSize: 13, margin: [0, 0, 0, 4] },
    kv("ระยะเวลา", `${range(summary.start, summary.end)} (${summary.durationText})`),
    kv("ค่าบริการต่อเดือน (ไม่รวม VAT)", baht(summary.monthlyTotal), columns.map((c) => `${c.label} ${summary.percent[c.key]}%`).join(" · ")),
    kv("ค่าบริการทั้งสัญญา (ไม่รวม VAT)", baht(summary.contractTotal)),
    kv("หลักประกัน e-LG (10%)", baht(summary.guarantee)),
    ...(oldPhases.length
      ? [section("ค่าบริการเดิม"), miniTable(["ช่วงวันที่", "ค่าบริการรายเดือน"], oldPhases.map((o) => [range(o.start, o.end), baht(o.monthly)]))]
      : []),
    section(multi ? "ค่าบริการตามเอกสารนี้ (แยกระยะ)" : "ค่าบริการตามเอกสารนี้"),
    miniTable(
      ["ช่วงวันที่", "ค่าบริการรายเดือน", ...phases[0].byService.map((x) => itemLabel(x.key, x.label))],
      phases.map((p) => [range(p.start, p.end), formatBaht(p.monthlyTotal), ...p.byService.map((x) => formatBaht(x.amount))]),
    ),
    payBox,
    {
      text: wrap("หมายเหตุ: เดือนเริ่มเรียกเก็บเป็นประมาณการ เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการ"),
      color: MUTED,
      fontSize: 12,
      margin: [0, 10, 0, 0],
    },
    ...sheet.warnings.map((w): Content => ({ text: wrap(w), color: MUTED, fontSize: 12 })),
  ];

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [28, 32, 28, 32],
    defaultStyle: { font: "Sarabun", fontSize: 15, lineHeight: 1.0, color: INK },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
