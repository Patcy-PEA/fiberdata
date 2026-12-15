/**
 * PDF ตารางคำนวณค่าบริการ (pdfmake ฝั่งเซิร์ฟเวอร์) — A4 แนวตั้ง ฟอนต์ Anuphan (เหมือนหน้าจอ)
 * ตารางรายเดือน: หน้าละไม่เกิน 4 ปีปฏิทิน (จบที่เดือน ธ.ค.) ตัวอักษรคงที่; หลายระยะคั่นด้วยแถวบอกระยะ
 *   คอลัมน์เหมือนหน้าจอ: … ชำระไว้ · ส่วนต่าง (ก่อนเดือน B และยอดรวมในแถว B) · ที่ต้องชำระ (แถว B + วงเล็บที่มา, หลัง B = ยอดปกติ)
 * หน้าสุดท้าย (หน้าใหม่) = สรุป: กล่อง "ที่ต้องชำระ" นำก่อน → ภาพรวมสัญญา → ค่าบริการเดิม/ตามเอกสารแยกระยะ
 * ฟอนต์ฝังจาก src/lib/quotations/fonts (Anuphan, OFL) — ตั้งซ้ำที่นี่เพื่อไม่แตะ quotationPdf
 */
import "server-only";
import path from "node:path";
import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { formatBaht } from "@/lib/billing";
import { fmtSheetDate, fmtSheetMonth, type SheetResult } from "./billing-sheet";
import { serviceRateText, thaiBreaks as wrap } from "./document";

const FONT_DIR = path.join(process.cwd(), "src/lib/quotations/fonts");
const regular = path.join(FONT_DIR, "Anuphan-Regular.ttf");
const bold = path.join(FONT_DIR, "Anuphan-SemiBold.ttf");
pdfmake.setFonts({ Anuphan: { normal: regular, bold, italics: regular, bolditalics: bold } });
(pdfmake as unknown as { setUrlAccessPolicy?: (f: () => boolean) => void }).setUrlAccessPolicy?.(() => false);

// โทนเดียวกับหน้าจอ: หมึกกรมท่า + เหลืองอ่อน (เอกสารส่งออก ไม่ใช่หน้าจอ จึงใช้ค่าตรงแทน token)
const INK = "#1b2a41";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const HEAD = "#f7f4fc";
const CREAM = "#fdf1c9";
const CREAM_EDGE = "#d4d7dd"; // เส้นกล่องสรุป: เทากลาง ไม่มีพื้นสี

const MARGIN = 24;
const BODY_W = 595 - MARGIN * 2;

export function billingSheetPdf(meta: { companyName: string; docLabel: string; oldFeeLabel?: string }, sheet: Extract<SheetResult, { ok: true }>): Promise<Buffer> {
  const { columns, rows, summary, phases, oldPhases } = sheet;
  const hasPaid = rows.some((r) => r.paid !== null);
  const bMonth = summary.firstDueMonth;
  const multi = phases.length > 1;
  const isAmend = hasPaid;
  const baht = (v: string | number) => formatBaht(v);

  // ───────── หน้า 1: ตารางรายเดือน (ย่อให้พอดีหน้า) ─────────
  // แบ่งหน้าตามปีปฏิทิน ≤ 4 ปี/หน้า (จบหน้าที่เดือน ธ.ค. เว้นแต่หมดสัญญา)
  const PAGE_YEARS = 4;
  const years = [...new Set(rows.map((r) => r.month.slice(0, 4)))];
  const groups: number[][] = [];
  rows.forEach((r, i) => (groups[Math.floor(years.indexOf(r.month.slice(0, 4)) / PAGE_YEARS)] ??= []).push(i));
  // ขนาดตัวอักษรคงที่ตามจำนวนคอลัมน์ แล้วย่อเท่าที่จำเป็นให้หน้าที่ยาวที่สุด (แถวเดือน + แถวบอกระยะ) พอดีหน้า A4
  const nStar = columns.length + (hasPaid ? 1 : 0);
  const baseFs = nStar >= 5 ? 8 : nStar >= 4 ? 9 : 9.5;
  const phaseAt = (from: string) => Math.max(0, phases.findIndex((p) => from >= p.start && from <= p.end));
  const maxLines = Math.max(...groups.map((g) => g.length + (phases.length > 1 ? 1 + g.filter((idx, k) => k > 0 && phaseAt(rows[idx].from) !== phaseAt(rows[g[k - 1]].from)).length : 0)));
  const pad = 1.6;
  const fs = Math.min(baseFs, Math.max(6.5, ((842 - MARGIN * 2 - 42 - 20) / maxLines - pad * 2) / 1.38));
  const lh = 1;

  const th = (text: string): TableCell => ({ text, alignment: "center", bold: true, fontSize: Math.min(9, fs + 1), lineHeight: 1, fillColor: HEAD }) as TableCell;
  const phaseOf = (from: string) => Math.max(0, phases.findIndex((p) => from >= p.start && from <= p.end));
  const phaseIdx = rows.map((r) => phaseOf(r.from));
  const multiPhase = phases.length > 1; // มีหลายระยะ → คั่นด้วยแถวบอกระยะ
  const head: TableCell[] = [
    th("วันเริ่มต้น"),
    th("วันสิ้นสุด"),
    th("วัน"),
    th("วันในเดือน"),
    ...columns.map((c) => th(c.label)),
    ...(hasPaid ? [th("ชำระไว้")] : []),
    th(isAmend ? "ส่วนต่าง" : "ทบเข้าเดือนแรก"),
    th("ที่ต้องชำระ"),
  ];
  const body: TableCell[][] = rows.map((r) => {
    const isB = r.month === bMonth;
    const mark = isB ? { bold: true, fillColor: CREAM } : {};
    const cell = (text: string, alignment: "left" | "center" | "right" = "right"): TableCell => ({ text, alignment, noWrap: true, ...mark }) as TableCell;
    const dueText = r.due === null ? "" : r.note ? `ยกเว้น${r.note === "OFFSET" ? " (หักลบ)" : ""}` : baht(r.due);
    // ช่องส่วนต่าง: ก่อน B = ส่วนต่างของเดือน, แถว B = ผลรวมส่วนต่างข้างบน, หลัง B = ว่าง (ตรงกับหน้าจอ)
    const diffText = isB ? (summary.arrearsFrom ? baht(summary.arrears) : "") : bMonth !== null && r.month < bMonth && r.diff !== null ? baht(r.diff) : "";
    // ก่อน B ช่อง "ที่ต้องชำระ" ว่าง; แถว B = ยอดรวม + วงเล็บที่มา
    const dueCell: TableCell =
      isB && summary.arrearsFrom
        ? ({ stack: [{ text: dueText, bold: true }, { text: `(${baht(summary.arrears)} + ${baht(summary.firstMonthCharge)})`, fontSize: Math.max(4.8, fs - 2.4), color: MUTED, bold: false, noWrap: true }], alignment: "right", fillColor: CREAM } as TableCell)
        : cell(bMonth !== null && r.month < bMonth ? "" : dueText);
    return [
      cell(fmtSheetDate(r.from), "center"),
      cell(fmtSheetDate(r.to), "center"),
      cell(String(r.days), "center"),
      cell(String(r.daysInMonth), "center"),
      ...columns.map((c) => cell(baht(r.amounts[c.key]))),
      ...(hasPaid ? [cell(r.paid ? baht(r.paid) : "")] : []),
      isB ? ({ text: diffText, alignment: "right", noWrap: true, ...mark } as TableCell) : cell(diffText),
      dueCell,
    ] as TableCell[];
  });
  const widths = [62, 62, 20, 44, ...columns.map(() => "*"), ...(hasPaid ? ["*"] : []), 62, 66];
  const cols = head.length;
  const band = (idx: number, first: boolean): TableCell[] => {
    const ph = phases[phaseIdx[idx]];
    const cont = first && idx > 0 && phaseIdx[idx] === phaseIdx[idx - 1] ? " (ต่อ)" : "";
    return [
      { text: `ระยะที่ ${phaseIdx[idx] + 1}${cont}  ตั้งแต่ ${fmtSheetDate(ph.start)} ถึง ${fmtSheetDate(ph.end)}  ·  ${baht(ph.monthlyTotal)} บาท/เดือน`, colSpan: cols, bold: true, alignment: "left", fillColor: HEAD } as TableCell,
      ...Array.from({ length: cols - 1 }, () => ({}) as TableCell),
    ];
  };
  const tablePages: Content[] = groups.flatMap((g, gi): Content[] => {
    const bodyRows = g.flatMap((idx, k) => (multiPhase && (k === 0 || phaseIdx[idx] !== phaseIdx[idx - 1]) ? [band(idx, k === 0), body[idx]] : [body[idx]]));
    return [
      { text: gi === 0 ? "ตารางแสดงการคำนวณค่าบริการ" : "ตารางแสดงการคำนวณค่าบริการ (ต่อ)", bold: true, fontSize: gi === 0 ? 15 : 12, ...(gi ? { pageBreak: "before" as const } : {}) } as Content,
      { text: wrap(`${meta.companyName} · ${meta.docLabel}`), color: MUTED, fontSize: 9, margin: [0, 1, 0, 6] } as Content,
      {
        table: { headerRows: 1, dontBreakRows: true, widths, body: [structuredClone(head), ...bodyRows] },
        layout: {
          hLineWidth: (i: number) => (i === 1 ? 0.9 : 0.3),
          vLineWidth: () => 0,
          hLineColor: (i: number) => (i === 1 ? INK : LINE),
          paddingLeft: () => 2.5,
          paddingRight: () => 2.5,
          paddingTop: (i: number) => (i === 0 ? 3 : pad),
          paddingBottom: (i: number) => (i === 0 ? 3 : pad),
        },
        fontSize: fs,
        lineHeight: lh,
      } as Content,
    ];
  });

  // ───────── หน้าสรุป ─────────
  const W = BODY_W - 40; // เนื้อหาหน้าสรุปเว้นขอบเพิ่มข้างละ 20
  const NUM = 104; // คอลัมน์ตัวเลขชิดขวา (ทศนิยมตรงกันทุกบรรทัด)
  const UNIT = 24;
  const row = (label: string, value: string, o: { unit?: string; sub?: string; bold?: boolean } = {}): TableCell[] => [
    { stack: [{ text: label }, ...(o.sub ? [{ text: o.sub, fontSize: 9, color: MUTED }] : [])] } as TableCell,
    { text: value, alignment: "right", bold: o.bold ?? true } as TableCell,
    { text: o.unit ?? "บาท", color: MUTED, fontSize: 9.5, margin: [4, 2, 0, 0] } as TableCell,
  ];
  const list = (rowsIn: TableCell[][], lineColor = LINE): Content => ({
    table: { widths: ["*", NUM, UNIT], body: rowsIn },
    layout: { hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i > 0 && i < node.table.body.length ? 0.5 : 0), vLineWidth: () => 0, hLineColor: () => lineColor, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 3, paddingBottom: () => 3 },
  });
  const span = (a: string, b: string) => `${fmtSheetDate(a)} – ${fmtSheetDate(b)}`;
  const h2 = (text: string): Content => ({ text, bold: true, fontSize: 12, margin: [0, 8, 0, 2] });

  const firstDueRow = rows.find((r) => r.month === bMonth);
  const split = summary.firstDueByService;
  const hero: Content = {
    table: {
      widths: [W - 8], // เซลล์ pdfmake เติมระยะขอบข้างละ 4 → ขอบขวาตรงกับรายการด้านล่าง
      body: [
        [
          {
            margin: [18, 5, 18, 5],
            stack: [
              ...(summary.arrearsFrom && summary.arrearsTo
                ? [
                    list(
                      [
                        row(`${isAmend ? "ส่วนต่างย้อนหลัง" : "ค่าบริการย้อนหลัง"} ${fmtSheetMonth(summary.arrearsFrom)} – ${fmtSheetMonth(summary.arrearsTo)}`, baht(summary.arrears), { sub: isAmend ? "ค่าใหม่ − ค่าเดิมที่ชำระไว้ ของแต่ละเดือน" : undefined }),
                        row(`ค่าบริการเดือน ${fmtSheetMonth(bMonth!)}`, baht(summary.firstMonthCharge)),
                      ],
                      CREAM_EDGE,
                    ),
                  ]
                : []),
              ...(split.length > 1
                ? [
                    { text: multi ? `แบ่งยอดนี้ตามสัดส่วนค่าบริการของระยะที่ ${summary.firstDuePhaseNo} (ระยะที่เดือน ${fmtSheetMonth(bMonth!)} ตกอยู่)` : "แบ่งยอดนี้ตามสัดส่วนค่าบริการแต่ละประเภท", fontSize: 9.5, color: MUTED, margin: [0, 6, 0, 3] } as Content,
                    {
                      columns: split.map((x) => ({ width: "*", stack: [{ text: `${x.label} · ${x.percent}%`, fontSize: 9.5, color: MUTED }, { text: `${baht(x.amount)} บาท`, bold: true, margin: [0, 1, 0, 0] }] })),
                    } as Content,
                  ]
                : []),
              { canvas: [{ type: "line" as const, x1: 0, y1: 0, x2: W - 44, y2: 0, lineWidth: 0.8, lineColor: CREAM_EDGE }], margin: [0, 5, 0, 5] as [number, number, number, number] },
              {
                columns: [
                  { stack: [{ text: "ที่ต้องชำระในเดือน", fontSize: 10.5, color: MUTED }, { text: fmtSheetMonth(bMonth!), bold: true, fontSize: 17, margin: [0, 1, 0, 0] }], width: "*" },
                  { stack: [{ text: baht(summary.firstDue ?? 0), bold: true, fontSize: 24, alignment: "right" }, { text: "บาท (ไม่รวมภาษีมูลค่าเพิ่ม)", fontSize: 9.5, color: MUTED, alignment: "right" }], width: "auto" },
                ],
              },
              ...(firstDueRow?.note === "EXEMPT" ? [{ text: "ยกเว้น — ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป", fontSize: 10, color: MUTED, margin: [0, 6, 0, 0] } as Content] : []),
              ...(summary.nextMonth
                ? [{ text: wrap(`และตั้งแต่เดือน ${fmtSheetMonth(summary.nextMonth)} เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน ${baht(summary.normalMonthly)} บาทต่อเดือน\n(ไม่รวมภาษีมูลค่าเพิ่ม)`), fontSize: 10.5, margin: [0, 12, 0, 0] } as Content]
                : []),
              ...(summary.nextMonth && summary.normalByService.length > 1
                ? [
                    {
                      table: {
                        widths: [16, "*", NUM, 54],
                        body: summary.normalByService.map((x, i) => [
                          { text: `${i + 1}.`, color: MUTED },
                          { text: x.label },
                          { text: baht(x.amount), alignment: "right", bold: true },
                          { text: "บาท/เดือน", color: MUTED, fontSize: 9.5, margin: [4, 2, 0, 0] },
                        ]) as TableCell[][],
                      },
                      layout: { hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i > 0 && i < node.table.body.length ? 0.5 : 0), vLineWidth: () => 0, hLineColor: () => CREAM_EDGE, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 1, paddingBottom: () => 1 },
                      margin: [0, 4, 0, 0],
                    } as Content,
                  ]
                : []),
            ],
          },
        ],
      ],
    },
    layout: { hLineWidth: () => 0.8, vLineWidth: () => 0.8, hLineColor: () => CREAM_EDGE, vLineColor: () => CREAM_EDGE },
  };

  // ตารางย่อย: คอลัมน์แรกช่วงวันที่ซ้าย ที่เหลือตัวเลขชิดขวา
  const mini = (headers: string[], bodyRows: string[][]): Content => ({
    table: {
      headerRows: 1,
      widths: [128, ...headers.slice(1).map(() => "*")],
      body: [
        headers.map((h, i) => ({ text: h, bold: true, fontSize: 10, fillColor: HEAD, alignment: i === 0 ? "left" : "right" }) as TableCell),
        ...bodyRows.map((r) => r.map((c, i) => ({ text: c, alignment: i === 0 ? "left" : "right", bold: i === 1, noWrap: i === 0 }) as TableCell)),
      ],
    },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => LINE, paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 2, paddingBottom: () => 2 },
    fontSize: 10,
  });

  // หลายระยะ: ระยะละ 1 กล่อง — หัว (ช่วงวันที่ + ยอดรวม/เดือน) แล้วแจกแจงประเภท อัตรา และยอด (อัตราดึงจากรายการในใบเสนอ)
  const phaseBlock = (p: (typeof phases)[number]): Content => ({
    unbreakable: true,
    table: {
      widths: [92, "*", 84],
      body: [
        [
          { text: `ระยะที่ ${phases.indexOf(p) + 1}  ตั้งแต่ ${fmtSheetDate(p.start)} ถึง ${fmtSheetDate(p.end)}`, bold: true, colSpan: 2, fillColor: HEAD },
          {},
          { text: `${baht(p.monthlyTotal)} บาท/เดือน`, bold: true, alignment: "right", fillColor: HEAD, noWrap: true },
        ] as TableCell[],
        ...p.byService.filter((x) => x.key !== "ADJUST" || Number(x.amount) !== 0).map(
          (x): TableCell[] => [
            { text: x.label },
            { text: wrap(serviceRateText(x.key, x.rates)), color: MUTED, fontSize: 9 },
            { text: baht(x.amount), alignment: "right" },
          ],
        ),
      ],
    },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => LINE, paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 1.5, paddingBottom: () => 1.5 },
    fontSize: 10,
  });

  const content: Content[] = [
    ...tablePages,
    {
      pageBreak: "before",
      margin: [20, 0, 20, 0],
      fontSize: 9.5,
      stack: [
        { text: "สรุป", bold: true, fontSize: 16 },
        { text: wrap(`${meta.companyName} · ${meta.docLabel}`), color: MUTED, fontSize: 10, margin: [0, 2, 0, 4] },
        h2("ภาพรวมสัญญา"),
        list([
          [{ text: `ระยะเวลา (${summary.durationText})` }, { text: span(summary.start, summary.end), bold: true, alignment: "right", colSpan: 2, noWrap: true }, {}] as TableCell[],
          ...(multi
            ? phases.map((p, i) => row(`ค่าบริการต่อเดือน ระยะที่ ${i + 1} (ไม่รวม VAT)`, baht(p.monthlyTotal), { sub: `${p.percentText}` }))
            : [row("ค่าบริการต่อเดือน (ไม่รวม VAT)", baht(summary.monthlyTotal), { sub: summary.percentText })]),
          row("ค่าบริการทั้งสัญญา (ไม่รวม VAT)", baht(summary.contractTotal)),
          row("หลักประกัน e-LG (10%)", baht(summary.guarantee)),
        ]),
        ...(oldPhases.length ? [h2(meta.oldFeeLabel ? `ค่าบริการเดิม (${meta.oldFeeLabel})` : "ค่าบริการเดิม"), mini(["ช่วงวันที่", "ค่าบริการรายเดือน"], oldPhases.map((o) => [span(o.start, o.end), baht(o.monthly)]))] : []),
        multi ? ({ text: "ค่าบริการตามเอกสารนี้ (แยกระยะ)", bold: true, fontSize: 13, margin: [0, 8, 0, 2] } as Content) : h2("ค่าบริการตามเอกสารนี้"),
        ...(multi
          ? phases.flatMap((p, i): Content[] => [...(i ? [{ text: "", margin: [0, 1, 0, 0] } as Content] : []), phaseBlock(p)])
          : [
              mini(
                ["ช่วงวันที่", "ค่าบริการรายเดือน", ...phases[0].byService.map((x) => x.label)],
                phases.map((p) => [span(p.start, p.end), baht(p.monthlyTotal), ...p.byService.map((x) => baht(x.amount))]),
              ),
            ]),
        { text: "", margin: [0, 2, 0, 0] },
        hero,
        { text: wrap("หมายเหตุ: เดือนเริ่มเรียกเก็บเป็นประมาณการ เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการ"), color: MUTED, fontSize: 9.5, margin: [0, 4, 0, 0] },
        ...sheet.warnings.map((w): Content => ({ text: wrap(w), color: MUTED, fontSize: 9.5 })),
      ],
    },
  ];

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageOrientation: "portrait",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Anuphan", fontSize: 11, lineHeight: 1.15, color: INK },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
