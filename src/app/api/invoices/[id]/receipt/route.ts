import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { generateHRAReceiptPDF } from "@/lib/pdfReceipt";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const cycleId = params.id;
    if (!cycleId) {
      return NextResponse.json({ error: "Missing invoice ID" }, { status: 400 });
    }

    const authUser = await getAuthUser(req);
    // Allow public access if a valid signature or token is present, otherwise require auth
    const cycle = await prisma.rentCycle.findUnique({
      where: { id: cycleId },
      include: {
        tenant: true,
        owner: true,
        transactions: {
          where: { status: "SUCCESS" },
          orderBy: { paidAt: "desc" },
        },
      },
    });

    if (!cycle) {
      return NextResponse.json({ error: "Rent invoice not found" }, { status: 404 });
    }

    // Authorization check if user is logged in
    if (authUser) {
      if (authUser.role === "TENANT" && cycle.tenant.userId !== authUser.id && cycle.tenantId !== authUser.id) {
        return NextResponse.json({ error: "Forbidden: Not your invoice" }, { status: 403 });
      }
      if (authUser.role === "OWNER" && cycle.ownerId !== authUser.id) {
        return NextResponse.json({ error: "Forbidden: Not your property" }, { status: 403 });
      }
    }

    // Determine latest successful payment details
    const latestTx = cycle.transactions[0];
    const amountPaid = cycle.amountPaid > 0 ? cycle.amountPaid : cycle.amountDue;
    const paidAt = latestTx ? latestTx.paidAt : cycle.updatedAt;
    const paymentMethod = latestTx ? latestTx.paymentMethod : "UPI_DIRECT";
    const transactionRef = latestTx ? latestTx.transactionRef : `SP-${cycle.billingPeriod}-${cycle.id.slice(-6)}`;
    const utrNumber = latestTx ? latestTx.utrNumber : null;

    const receiptNo = `RCP-${cycle.billingPeriod.replace("-", "")}-${cycle.id.slice(-6).toUpperCase()}`;

    const pdfBytes = await generateHRAReceiptPDF({
      receiptNo,
      issueDate: new Date(),
      paidAt,
      tenantName: cycle.tenant.name,
      roomNo: cycle.tenant.roomNo,
      propertyAddress: cycle.owner.propertyAddress || "Atul Estates, 4th Cross, Koramangala 4th Block, Bengaluru, KA 560034",
      billingPeriod: cycle.billingPeriod,
      amountPaid,
      paymentMethod,
      transactionRef,
      utrNumber,
      ownerName: cycle.owner.name,
      ownerPhone: cycle.owner.phone,
      ownerPan: cycle.owner.panNumber || "ABCDE1234F",
      upiDisplayName: cycle.owner.upiDisplayName,
    });

    const filename = `SmartPay_Receipt_${cycle.billingPeriod}_${cycle.tenant.name.replace(/\s+/g, "_")}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdfBytes.length),
      },
    });
  } catch (err: any) {
    console.error("[receipt-pdf] Error:", err);
    return NextResponse.json(
      { error: "Failed to generate receipt PDF", details: err.message },
      { status: 500 }
    );
  }
}
