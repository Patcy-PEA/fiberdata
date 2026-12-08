/**
 * PDF ของใบเสนอ (pdfmake ฝั่งเซิร์ฟเวอร์) — จัดหน้าเท่ากับไฟล์ Word: A4 ขอบ 72pt, TH Sarabun New 16/14pt
 * ฟอนต์ฝังจาก src/lib/quotations/fonts (TH Sarabun New ของ SIPA แจกจ่ายได้)
 */
import "server-only";
import path from "node:path";
import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { thaiBreaks as wrap, type DocSection, type QuotationDoc } from "./document";

const FONT_DIR = path.join(process.cwd(), "src/lib/quotations/fonts");
const regular = path.join(FONT_DIR, "THSarabunNew.ttf");
const bold = path.join(FONT_DIR, "THSarabunNew-Bold.ttf");
pdfmake.setFonts({ Sarabun: { normal: regular, bold, italics: regular, bolditalics: bold } });
// ไม่โหลดไฟล์/URL ภายนอก (เอกสารไม่มีรูป)
(pdfmake as unknown as { setUrlAccessPolicy?: (f: () => boolean) => void }).setUrlAccessPolicy?.(() => false);

const pt = (dxa: number) => dxa / 20;
const LINE = 1.04; // ระยะบรรทัดเท่า single spacing ของ Word กับฟอนต์นี้ (วัดจากภาพเทียบ)
function table(s: DocSection): Content {
  const w = s.widths;
  const last = w.length - 1;
  const c = (text: string, alignment: string, o: Partial<{ bold: boolean; colSpan: number }> = {}): TableCell => ({ text: wrap(text), alignment, ...o }) as TableCell;
  const fill = (n: number) => Array.from({ length: n }, () => ({}) as TableCell);
  const body: TableCell[][] = [
    s.headers.map((h) => ({ text: h, alignment: "center", bold: true, verticalAlignment: "middle", noWrap: true }) as TableCell),
    ...s.rows.map((r) => r.cells.map((x, i) => c(x, s.aligns[i]))),
  ];
  if (s.minRow) body.push([c(s.minRow.no, "center"), c(s.minRow.text, "left", { colSpan: last - 1 }), ...fill(last - 2), c(s.minRow.amount, "right")]);
  body.push([c(s.totalLabel, "center", { bold: true, colSpan: last }), ...fill(last - 1), c(s.total, "right", { bold: true })]);
  return {
    table: { headerRows: 1, dontBreakRows: true, widths: w.map((x) => pt(x) - 2 * 5.4 - 0.5), body },
    // Word: ขอบเซลล์ซ้าย/ขวา 108 dxa, แถวสูงขั้นต่ำ 454 dxa
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingLeft: () => 5.4, paddingRight: () => 5.4, paddingTop: () => 2, paddingBottom: () => 2 },
    margin: [0, 0, 0, 0],
  };
}

function notes(list: string[]): Content[] {
  if (!list.length) return [];
  if (list.length === 1) return [{ text: [{ text: "หมายเหตุ", decoration: "underline" }, `: ${wrap(list[0])}`], fontSize: 14 }];
  return [
    { text: [{ text: "หมายเหตุ", decoration: "underline" }, ": "], fontSize: 14 },
    ...list.map((n, i): Content => ({ text: `${i + 1}. ${wrap(n)}`, fontSize: 14, leadingIndent: pt(425) })),
  ];
}

export function quotationPdf(doc: QuotationDoc): Promise<Buffer> {
  const content: Content[] = [
    { text: doc.enclosure, bold: true },
    { text: doc.title, bold: true },
  ];
  doc.phases.forEach((p, pi) => {
    if (p.heading)
      content.push({ text: [{ text: p.heading.label, decoration: "underline" }, wrap(p.heading.rest)], pageBreak: pi > 0 ? "before" : undefined });
    if (p.totalText) content.push({ text: wrap(p.totalText), leadingIndent: pt(851) });
    for (const s of p.sections)
      content.push(
        { text: wrap(s.title), bold: true, margin: [pt(1418), 6, 0, 0] },
        { text: wrap(s.rateText), bold: true, margin: [pt(1077), 0, 0, 8], leadingIndent: pt(567) },
        table(s),
        ...notes(s.notes),
      );
  });
  if (doc.note) content.push(...notes([doc.note]));

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [72, 72, 72, 72],
    defaultStyle: { font: "Sarabun", fontSize: 16, lineHeight: LINE },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
