import { getCurrentUser } from "@/lib/auth";
import { REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { contentDisposition } from "@/lib/files/storage";
import { buildBillingSheet } from "@/lib/quotations/billing-sheet";
import { billingSheetPdf } from "@/lib/quotations/billing-sheet-pdf";
import { billingSheetXlsx } from "@/lib/quotations/billing-sheet-xlsx";
import { loadSheetData } from "@/lib/quotations/load-sheet";

/** GET /api/quotations/:id/calc?format=pdf|xlsx — ตารางคำนวณค่าบริการ (ทุก role อ่านได้ ใช้เดือนที่บันทึกไว้) */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await getCurrentUser();
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "pdf" && format !== "xlsx") return Response.json({ message: "format ต้องเป็น pdf หรือ xlsx" }, { status: 400 });

  const data = await loadSheetData((await params).id);
  if (!data) return Response.json({ message: "ไม่พบใบเสนอ" }, { status: 404 });
  if (!data.input.billingStart) return Response.json({ message: "ยังไม่ได้บันทึกเดือนที่คาดว่าจะเริ่มเรียกเก็บ" }, { status: 400 });
  const sheet = buildBillingSheet(data.input);
  if (!sheet.ok) return Response.json({ message: sheet.reason }, { status: 400 });

  const docLabel = data.revisionType === "ORIGINAL" ? "สัญญาใหม่" : `${REVISION_TYPE_LABEL[data.revisionType]} ของสัญญา ${data.contractNo ?? "—"}`;
  const oldFeeLabel = data.revisionType === "ORIGINAL" ? undefined : data.input.paidMonthly ? "ระบุเอง" : `ตามสัญญา ${data.contractNo ?? "เดิม"}`;
  const body =
    format === "pdf"
      ? await billingSheetPdf({ companyName: data.companyName, docLabel, oldFeeLabel }, sheet)
      : await billingSheetXlsx({ companyName: data.companyName, docLabel, isAmendment: data.revisionType !== "ORIGINAL", oldFeeLabel }, sheet, {
          billingStart: data.input.billingStart,
          paidTo: data.input.paidTo,
        });
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-length": String(body.byteLength),
      "content-disposition": contentDisposition(`ตารางคำนวณค่าบริการ ${data.companyName}.${format}`, true),
      "cache-control": "private, max-age=0",
    },
  });
}
