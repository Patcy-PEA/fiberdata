/** Word ของแบบยืนยันการเชื่อมต่อระบบสื่อสาร — A4 ขอบ 1 นิ้ว TH Sarabun New 16pt (เหมือนใบเสนอ) */
import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from "docx";
import { thaiBreaks } from "@/lib/quotations/document";
import type { Align, ConnectionDoc, ConnTable } from "./document";
import { TABLE_WIDTH } from "./document";

const FONT = "TH Sarabun New";
const BODY = 32;
const SMALL = 28;
const JC: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

const run = (text: string, o: { bold?: boolean; underline?: boolean; size?: number } = {}) =>
  new TextRun({ text, bold: o.bold, boldComplexScript: o.bold, underline: o.underline ? { type: UnderlineType.SINGLE } : undefined, size: o.size ?? BODY, sizeComplexScript: o.size ?? BODY });
const para = (children: TextRun[] | ImageRun[], o: ConstructorParameters<typeof Paragraph>[0] = {}) => new Paragraph({ ...(typeof o === "string" ? {} : o), children });

const line = { style: BorderStyle.SINGLE, size: 4, color: "auto" };
const grid = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };
const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
const noBorders = { top: none, bottom: none, left: none, right: none };
const height = { value: 454, rule: HeightRule.ATLEAST };

function cell(text: string, width: number, align: Align, bold = false) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({ alignment: JC[align], children: [new TextRun({ text: thaiBreaks(text), bold, boldComplexScript: bold, size: BODY, sizeComplexScript: BODY })] })],
  });
}

function table(t: ConnTable) {
  return new Table({
    width: { size: TABLE_WIDTH, type: WidthType.DXA },
    columnWidths: t.widths,
    layout: TableLayoutType.FIXED,
    borders: grid,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, height, children: t.headers.map((h, i) => cell(h, t.widths[i], "center", true)) }),
      ...t.rows.map((r) => new TableRow({ cantSplit: true, height, children: r.map((x, i) => cell(x, t.widths[i], t.aligns[i])) })),
    ],
  });
}

function signerCell(s: ConnectionDoc["signers"][number]) {
  const w = TABLE_WIDTH / 2;
  const sig = s.signature
    ? para([new ImageRun({ type: s.signature.type, data: s.signature.data, transformation: { width: 150, height: 54 } })], { alignment: AlignmentType.CENTER, keepNext: true })
    : para([run(" ")], { spacing: { before: 400, after: 400 }, keepNext: true });
  const center = (t: string, keep = true) => para([run(thaiBreaks(t))], { alignment: AlignmentType.CENTER, keepNext: keep });
  return new TableCell({
    width: { size: w, type: WidthType.DXA },
    borders: noBorders,
    children: [center(s.role), sig, center("ลงชื่อ ………………………………………"), center(s.name), center(s.position), center(s.date, false)],
  });
}

export async function connectionDocx(doc: ConnectionDoc): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [
    para([run(doc.org, { bold: true })], { alignment: AlignmentType.CENTER }),
    para([run(doc.title, { bold: true })], { alignment: AlignmentType.CENTER, spacing: { after: 120 } }),
    ...doc.dates.map((d) => para([run(d)], { alignment: AlignmentType.RIGHT })),
  ];
  for (const s of doc.sections) {
    children.push(para([run(s.heading, { bold: true })], { spacing: { before: 120 }, keepNext: true }));
    for (const r of s.rows) children.push(para([run(`${r.label} `), run(r.value, { underline: false })], { indent: { left: 425 } }));
  }
  children.push(para([run(doc.tablesHeading, { bold: true })], { spacing: { before: 120 }, keepNext: true }));
  for (const t of doc.tables) children.push(para([run(t.title, { bold: true })], { indent: { left: 425 }, spacing: { before: 80, after: 60 }, keepNext: true }), table(t));
  children.push(
    para([run(`${doc.certify.checked ? "[ x ]" : "[    ]"} ${doc.certify.text}`)], { spacing: { before: 200, after: 120 }, keepNext: true }),
    new Table({
      width: { size: TABLE_WIDTH, type: WidthType.DXA },
      columnWidths: [TABLE_WIDTH / 2, TABLE_WIDTH / 2],
      layout: TableLayoutType.FIXED,
      borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
      rows: [new TableRow({ cantSplit: true, children: doc.signers.map(signerCell) })],
    }),
  );
  void SMALL;

  const file = new Document({
    styles: { default: { document: { run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: BODY, sizeComplexScript: BODY }, paragraph: { spacing: { after: 0, line: 240 } } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 708, footer: 708 } } }, children }],
  });
  return Packer.toBuffer(file);
}
