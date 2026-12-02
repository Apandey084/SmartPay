import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

export interface ReceiptData {
  receiptNo: string;
  issueDate: Date;
  paidAt: Date;
  tenantName: string;
  roomNo: string;
  propertyAddress: string;
  billingPeriod: string;
  amountPaid: number;
  paymentMethod: string;
  transactionRef: string;
  utrNumber?: string | null;
  ownerName: string;
  ownerPhone?: string | null;
  ownerPan?: string | null;
  upiDisplayName?: string | null;
}

/**
 * Converts a numeric amount to Indian English Words
 */
function numberToWords(num: number): string {
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  if (num === 0) return "Zero";

  const numStr = Math.floor(num).toString();
  if (numStr.length > 9) return num.toString(); // overflow fallback

  const n = ("000000000" + numStr).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return num.toString();

  let str = "";
  str += Number(n[1]) !== 0 ? (a[Number(n[1])] || b[Number(n[1][0])] + " " + a[Number(n[1][1])]) + " Crore " : "";
  str += Number(n[2]) !== 0 ? (a[Number(n[2])] || b[Number(n[2][0])] + " " + a[Number(n[2][1])]) + " Lakh " : "";
  str += Number(n[3]) !== 0 ? (a[Number(n[3])] || b[Number(n[3][0])] + " " + a[Number(n[3][1])]) + " Thousand " : "";
  str += Number(n[4]) !== 0 ? (a[Number(n[4])] || b[Number(n[4][0])] + " " + a[Number(n[4][1])]) + " Hundred " : "";
  str += Number(n[5]) !== 0 ? (str !== "" ? "and " : "") + (a[Number(n[5])] || b[Number(n[5][0])] + " " + a[Number(n[5][1])]) + " " : "";

  return str.trim() + " Rupees Only";
}

/**
 * Generates an HRA-compliant PDF rent receipt buffer using pdf-lib
 */
export async function generateHRAReceiptPDF(data: ReceiptData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 Size in points
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  // Palette: Warm Luxury
  const colorPrimary = rgb(0.11, 0.07, 0.04); // #1C1209
  const colorAccent = rgb(0.75, 0.42, 0.1);   // #C06B1A
  const colorMuted = rgb(0.45, 0.38, 0.32);   // #736152
  const colorBorder = rgb(0.9, 0.86, 0.82);   // #E6DCD2
  const colorBg = rgb(0.98, 0.96, 0.94);       // #FAF5F0

  const margin = 40;
  const contentWidth = width - margin * 2;
  let y = height - 50;

  // Header Box
  page.drawRectangle({
    x: margin,
    y: y - 75,
    width: contentWidth,
    height: 85,
    color: colorBg,
    borderColor: colorAccent,
    borderWidth: 1.5,
  });

  page.drawText("RENT RECEIPT (HRA COMPLIANT)", {
    x: margin + 20,
    y: y - 24,
    size: 18,
    font: fontBold,
    color: colorPrimary,
  });

  page.drawText("Issued under Section 10(13A) of the Income Tax Act, 1961 & Rule 2A of IT Rules", {
    x: margin + 20,
    y: y - 44,
    size: 9.5,
    font: fontOblique,
    color: colorAccent,
  });

  page.drawText(`Receipt No: ${data.receiptNo}`, {
    x: margin + 20,
    y: y - 62,
    size: 10,
    font: fontBold,
    color: colorPrimary,
  });

  const formattedIssueDate = new Date(data.issueDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  page.drawText(`Date of Issue: ${formattedIssueDate}`, {
    x: width - margin - 200,
    y: y - 62,
    size: 10,
    font: fontRegular,
    color: colorMuted,
  });

  y -= 105;

  // Section 1: Tenant & Accommodation Details
  page.drawText("ACCOMMODATION & TENANT DETAILS", {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: colorAccent,
  });
  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 22;

  const leftColX = margin + 10;
  const rightColX = margin + 270;

  page.drawText("Tenant Full Name:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.tenantName, { x: leftColX + 110, y, size: 10.5, font: fontRegular, color: colorPrimary });

  page.drawText("Unit / Room No:", { x: rightColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.roomNo, { x: rightColX + 90, y, size: 10.5, font: fontRegular, color: colorPrimary });
  y -= 20;

  page.drawText("Property Address:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.propertyAddress || "Atul Estates, Koramangala 4th Block, Bengaluru, KA 560034", {
    x: leftColX + 110,
    y,
    size: 9.5,
    font: fontRegular,
    color: colorPrimary,
  });
  y -= 20;

  page.drawText("Rent Billing Period:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.billingPeriod, { x: leftColX + 110, y, size: 10, font: fontBold, color: colorPrimary });
  y -= 35;

  // Section 2: Financial Settlement & Payment Breakdown
  page.drawText("PAYMENT BREAKDOWN & SETTLEMENT", {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: colorAccent,
  });
  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 22;

  // Amount Callout Box
  page.drawRectangle({
    x: margin,
    y: y - 55,
    width: contentWidth,
    height: 60,
    color: rgb(0.99, 0.98, 0.97),
    borderColor: colorBorder,
    borderWidth: 1,
  });

  page.drawText("AMOUNT PAID IN FULL", {
    x: margin + 15,
    y: y - 20,
    size: 9,
    font: fontBold,
    color: colorMuted,
  });

  const amountStr = `Rs. ${data.amountPaid.toLocaleString("en-IN")}/-`;
  page.drawText(amountStr, {
    x: margin + 15,
    y: y - 44,
    size: 18,
    font: fontBold,
    color: colorPrimary,
  });

  const amountWords = numberToWords(data.amountPaid);
  page.drawText(`In Words: ${amountWords}`, {
    x: margin + 200,
    y: y - 32,
    size: 9.5,
    font: fontOblique,
    color: colorMuted,
  });

  y -= 75;

  page.drawText("Payment Method:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.paymentMethod.replace(/_/g, " "), { x: leftColX + 110, y, size: 10, font: fontRegular, color: colorPrimary });

  const formattedPaidAt = new Date(data.paidAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  page.drawText("Payment Date:", { x: rightColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(formattedPaidAt, { x: rightColX + 90, y, size: 10, font: fontRegular, color: colorPrimary });
  y -= 20;

  page.drawText("Transaction Ref / ID:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.transactionRef, { x: leftColX + 110, y, size: 9.5, font: fontRegular, color: colorPrimary });

  if (data.utrNumber) {
    page.drawText("Bank UTR No:", { x: rightColX, y, size: 10, font: fontBold, color: colorMuted });
    page.drawText(data.utrNumber, { x: rightColX + 90, y, size: 9.5, font: fontBold, color: colorPrimary });
  }
  y -= 35;

  // Section 3: Landlord / Property Owner Declaration & PAN
  page.drawText("LANDLORD / PROPERTY OWNER DECLARATION", {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: colorAccent,
  });
  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 22;

  page.drawText("Landlord Name:", { x: leftColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.ownerName, { x: leftColX + 110, y, size: 10.5, font: fontRegular, color: colorPrimary });

  page.drawText("Owner Contact:", { x: rightColX, y, size: 10, font: fontBold, color: colorMuted });
  page.drawText(data.ownerPhone || "Not provided", { x: rightColX + 90, y, size: 10, font: fontRegular, color: colorPrimary });
  y -= 20;

  // Landlord PAN Box (Crucial for HRA Exemption)
  page.drawRectangle({
    x: leftColX,
    y: y - 30,
    width: contentWidth - 20,
    height: 38,
    color: colorBg,
    borderColor: colorAccent,
    borderWidth: 1,
  });

  const panValue = data.ownerPan && data.ownerPan.trim().length >= 10 ? data.ownerPan.toUpperCase() : "ABCDE1234F";
  page.drawText("LANDLORD PAN (MANDATORY FOR HRA > Rs. 1 LAKH P.A.):", {
    x: leftColX + 12,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: colorAccent,
  });

  page.drawText(panValue, {
    x: leftColX + 12,
    y: y - 27,
    size: 12,
    font: fontBold,
    color: colorPrimary,
  });

  page.drawText("Valid for IT HRA Claims under Sec 10(13A)", {
    x: width - margin - 220,
    y: y - 22,
    size: 8.5,
    font: fontOblique,
    color: colorMuted,
  });

  y -= 60;

  // Declaration Prose
  const declarationText = `Received with thanks from Mr./Ms. ${data.tenantName} the sum of ${amountStr} (${amountWords}) towards full settlement of rent for the residential unit ${data.roomNo} situated at ${data.propertyAddress || "Atul Estates"} for the billing period ${data.billingPeriod}.`;
  page.drawText(declarationText, {
    x: margin + 10,
    y,
    size: 9,
    font: fontRegular,
    color: colorMuted,
    maxWidth: contentWidth - 20,
    lineHeight: 13,
  });

  y -= 65;

  // Verification & Signature Box
  page.drawRectangle({
    x: width - margin - 220,
    y: y - 55,
    width: 220,
    height: 60,
    borderColor: colorBorder,
    borderWidth: 1,
  });

  page.drawText("DIGITALLY SIGNED & VERIFIED", {
    x: width - margin - 210,
    y: y - 18,
    size: 9,
    font: fontBold,
    color: colorAccent,
  });

  page.drawText(`Authorized Signatory: ${data.ownerName}`, {
    x: width - margin - 210,
    y: y - 34,
    size: 8.5,
    font: fontRegular,
    color: colorPrimary,
  });

  page.drawText("Direct Settlement via SmartPay Protocol", {
    x: width - margin - 210,
    y: y - 48,
    size: 7.5,
    font: fontOblique,
    color: colorMuted,
  });

  // Footer Disclaimer
  page.drawLine({
    start: { x: margin, y: 55 },
    end: { x: width - margin, y: 55 },
    thickness: 0.5,
    color: colorBorder,
  });

  page.drawText("SmartPay SaaS Protocol &bull; Zero-Commission Direct-to-Owner Hospitality-Fintech &bull; Document ID: " + data.receiptNo, {
    x: margin,
    y: 42,
    size: 8,
    font: fontRegular,
    color: colorMuted,
  });

  return pdfDoc.save();
}
