/**
 * เอกสาร Word ของใบเสนอ — ค่าการจัดหน้าคัดจาก XML ของไฟล์ตัวอย่าง "รายละเอียดค่าบริการ.docx"
 * A4 ขอบ 1 นิ้ว · TH Sarabun New 16pt (หมายเหตุ 14pt) · single spacing · ตาราง Table Grid 9067 dxa แถวสูงขั้นต่ำ 454
 */
import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
  type IParagraphOptions,
} from "docx";
import { BR, thaiBreaks, type Align, type DocSection, type QuotationDoc } from "./document";

const FONT = "TH Sarabun New";
const BODY = 32; // half-points = 16pt
const NOTE = 28; // 14pt

const JC: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };
const run = (text: string, o: { bold?: boolean; underline?: boolean; size?: number } = {}) =>
  new TextRun({ text, bold: o.bold, boldComplexScript: o.bold, underline: o.underline ? { type: UnderlineType.SINGLE } : undefined, size: o.size ?? BODY, sizeComplexScript: o.size ?? BODY });
const para = (children: TextRun[], o: IParagraphOptions = {}) => new Paragraph({ alignment: AlignmentType.THAI_DISTRIBUTE, ...o, children });

const border = { style: BorderStyle.SINGLE, size: 4, color: "auto" };
const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };

function cell(text: string, width: number, align: Align, o: { bold?: boolean; span?: number; vcenter?: boolean } = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: o.span,
    verticalAlign: o.vcenter ? VerticalAlign.CENTER : undefined,
    children: [new Paragraph({ alignment: JC[align], children: text.split(BR).map((t, i) => new TextRun({ text: thaiBreaks(t), break: i ? 1 : undefined, bold: o.bold, boldComplexScript: o.bold, size: BODY, sizeComplexScript: BODY })) })],
  });
}

function table(s: DocSection) {
  const w = s.widths;
  const height = { value: 454, rule: HeightRule.ATLEAST };
  const last = w.length - 1;
  const spanW = w.slice(0, last).reduce((a, b) => a + b, 0);
  const rows = [
    new TableRow({ tableHeader: true, cantSplit: true, height, children: s.headers.map((h, i) => cell(h, w[i], "center", { bold: true, vcenter: true })) }),
    ...s.rows.map((r) => new TableRow({ cantSplit: true, height, children: r.cells.map((c, i) => cell(c, w[i], s.aligns[i])) })),
  ];
  if (s.minRow)
    rows.push(
      new TableRow({
        cantSplit: true,
        height,
        children: [cell(s.minRow.no, w[0], "center"), cell(s.minRow.text, spanW - w[0], "left", { span: last - 1 }), cell(s.minRow.amount, w[last], "right")],
      }),
    );
  rows.push(new TableRow({ cantSplit: true, height, children: [cell(s.totalLabel, spanW, "center", { bold: true, span: last, vcenter: true }), cell(s.total, w[last], "right", { bold: true })] }));
  return new Table({ width: { size: w.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: w, layout: TableLayoutType.FIXED, borders, rows });
}

function notes(list: string[]) {
  if (!list.length) return [];
  const head = run("หมายเหตุ", { underline: true, size: NOTE });
  if (list.length === 1) return [para([head, run(`: ${thaiBreaks(list[0])}`, { size: NOTE })])];
  return [
    para([head, run(": ", { size: NOTE })]),
    ...list.map((n, i) => para([run(`${i + 1}. ${thaiBreaks(n)}`, { size: NOTE })], { indent: { firstLine: 425 } })),
  ];
}

export async function quotationDocx(doc: QuotationDoc): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [para([run(doc.enclosure, { bold: true })]), para([run(doc.title, { bold: true })])];
  doc.phases.forEach((p, pi) => {
    if (p.heading)
      children.push(
        para([...(pi > 0 ? [new PageBreak()] : []), run(p.heading.label, { underline: true }), run(p.heading.rest)] as TextRun[]),
      );
    if (p.totalText) children.push(para([run(p.totalText)], { indent: { firstLine: 851 } }));
    for (const s of p.sections) {
      children.push(
        para([run(s.title, { bold: true })], { alignment: AlignmentType.LEFT, indent: { left: 1418 }, spacing: { before: 120 } }),
        para([run(s.rateText, { bold: true })], { alignment: AlignmentType.LEFT, indent: { left: 1077, firstLine: 567 }, spacing: { after: 160 } }),
        table(s),
        ...notes(s.notes),
      );
    }
  });
  if (doc.note) children.push(...notes([doc.note]));

  const file = new Document({
    styles: {
      default: {
        document: { run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: BODY, sizeComplexScript: BODY }, paragraph: { spacing: { after: 0, line: 240 } } },
      },
    },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 708, footer: 708 } } }, children }],
  });
  return Packer.toBuffer(file);
}
