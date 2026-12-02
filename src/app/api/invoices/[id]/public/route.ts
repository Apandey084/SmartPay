import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { buildUpiPaymentUri, isValidUpiVpa } from "@/lib/upi";

export const dynamic = "force-dynamic";

/**
 * Public read-only invoice summary for 1-Tap Direct UPI checkout (/pay/[invoiceId]).
 * Exposes only non-sensitive billing fields and the Owner's verified UPI URI.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const invoiceId = params.id;
    if (!invoiceId || invoiceId.length < 12) {
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    const cycle = await prisma.rentCycle.findUnique({
      where: { id: invoiceId },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            roomNo: true,
          },
        },
        owner: {
          select: {
            name: true,
            upiId: true,
            upiDisplayName: true,
            propertyAddress: true,
          },
        },
      },
    });

    if (!cycle) {
      return NextResponse.json({ error: "Rent invoice not found" }, { status: 404 });
    }

    const balanceDue = Number(Math.max(0, cycle.amountDue - cycle.amountPaid).toFixed(2));
    const payeeName = cycle.owner.upiDisplayName || cycle.owner.name || "SmartPay Property";
    const isOwnerUpiConfigured = isValidUpiVpa(cycle.owner.upiId);

    let upiIntent = null;
    if (isOwnerUpiConfigured && balanceDue > 0) {
      const transactionRef = `SP-${cycle.billingPeriod.replace("-", "")}-${cycle.id.slice(-6).toUpperCase()}`;
      const transactionNote = `Rent-${cycle.billingPeriod}-${cycle.tenant.roomNo}`;
      upiIntent = buildUpiPaymentUri({
        payeeVpa: cycle.owner.upiId!,
        payeeName,
        amount: balanceDue,
        transactionRef,
        transactionNote,
      });
    }

    return NextResponse.json({
      id: cycle.id,
      billingPeriod: cycle.billingPeriod,
      amountDue: cycle.amountDue,
      amountPaid: cycle.amountPaid,
      balanceDue,
      lateFeeAmount: cycle.lateFeeAmount,
      dueDate: cycle.dueDate,
      paymentStatus: cycle.paymentStatus,
      tenant: cycle.tenant,
      owner: {
        name: cycle.owner.name,
        upiId: cycle.owner.upiId,
        upiDisplayName: payeeName,
        propertyAddress: cycle.owner.propertyAddress,
        isOwnerUpiConfigured,
      },
      upiIntent,
    });
  } catch (err: any) {
    console.error("[GET /api/invoices/[id]/public] Error:", err);
    return NextResponse.json({ error: "Failed to load invoice" }, { status: 500 });
  }
}
