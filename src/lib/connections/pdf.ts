/** PDF ของแบบยืนยันการเชื่อมต่อระบบสื่อสาร (pdfmake) — จัดหน้าเท่าไฟล์ Word: A4 ขอบ 72pt TH Sarabun New 16pt */
import "server-only";
import path from "node:path";
import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { thaiBreaks as wrap } from "@/lib/quotations/document";
import type { ConnectionDoc, ConnTable } from "./document";

const FONT_DIR = path.join(process.cwd(), "src/lib/quotations/fonts");
const regular = path.join(FONT_DIR, "THSarabunNew.ttf");
const bold = path.join(FONT_DIR, "THSarabunNew-Bold.ttf");
pdfmake.setFonts({ Sarabun: { normal: regular, bold, italics: regular, bolditalics: bold } });
(pdfmake as unknown as { setUrlAccessPolicy?: (f: () => boolean) => void }).setUrlAccessPolicy?.(() => false);

const pt = (dxa: number) => dxa / 20;
const LINE = 1.04;

function table(t: ConnTable): Content {
  const body: TableCell[][] = [
    t.headers.map((h) => ({ text: wrap(h), alignment: "center", bold: true, verticalAlignment: "middle" }) as TableCell),
    ...t.rows.map((r) => r.map((x, i) => ({ text: wrap(x), alignment: t.aligns[i] }) as TableCell)),
  ];
  return {
    table: { headerRows: 1, dontBreakRows: true, widths: t.widths.map((x) => pt(x) - 2 * 5.4 - 0.5), body },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingLeft: () => 5.4, paddingRight: () => 5.4, paddingTop: () => 2, paddingBottom: () => 2 },
  };
}

export function connectionPdf(doc: ConnectionDoc): Promise<Buffer> {
  const content: Content[] = [
    { text: doc.org, bold: true, alignment: "center" },
    { text: doc.title, bold: true, alignment: "center", margin: [0, 0, 0, 6] },
    ...doc.dates.map((d): Content => ({ text: d, alignment: "right" })),
  ];
  for (const s of doc.sections) {
    content.push({ text: s.heading, bold: true, margin: [0, 6, 0, 0] });
    for (const r of s.rows) content.push({ text: `${r.label} ${wrap(r.value)}`, margin: [pt(425), 0, 0, 0] });
  }
  content.push({ text: doc.tablesHeading, bold: true, margin: [0, 6, 0, 0] });
  for (const t of doc.tables) {
    const title: Content = { text: t.title, bold: true, margin: [pt(425), 4, 0, 3] };
    // ตารางสั้นอยู่ก้อนเดียวกับหัวตาราง ไม่ให้หัวค้างท้ายหน้า; ตารางยาวปล่อยข้ามหน้า (หัวคอลัมน์ซ้ำเอง)
    if (t.rows.length <= 8) content.push({ unbreakable: true, stack: [title, table(t)] });
    else content.push(title, table(t));
  }

  // ข้อความรับรอง + ช่องเซ็น อยู่ก้อนเดียวกัน ไม่ถูกตัดข้ามหน้า
  const signer = (s: ConnectionDoc["signers"][number]): Content => ({
    stack: [
      { text: s.role, alignment: "center" },
      s.signature
        ? { image: `data:image/${s.signature.type === "png" ? "png" : "jpeg"};base64,${s.signature.data.toString("base64")}`, fit: [150, 54], alignment: "center", margin: [0, 6, 0, 2] }
        : { text: " ", margin: [0, 20, 0, 20] },
      { text: "ลงชื่อ ………………………………………", alignment: "center" },
      { text: wrap(s.name), alignment: "center" },
      { text: wrap(s.position), alignment: "center" },
      { text: wrap(s.date), alignment: "center" },
    ],
  });
  content.push({
    unbreakable: true,
    margin: [0, 10, 0, 0],
    stack: [{ text: `${doc.certify.checked ? "[ x ]" : "[    ]"} ${doc.certify.text}`, margin: [0, 0, 0, 8] }, { columns: doc.signers.map(signer), columnGap: 12 }],
  });

  const def: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [72, 72, 72, 72],
    defaultStyle: { font: "Sarabun", fontSize: 16, lineHeight: LINE },
    content,
  };
  return pdfmake.createPdf(def).getBuffer();
}
