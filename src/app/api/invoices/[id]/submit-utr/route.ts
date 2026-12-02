import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { sendOwnerUTRClaimAlert } from "@/services/notificationService";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const UTR_REGEX = /^\d{12}$/;

/**
 * POST /api/invoices/[id]/submit-utr
 * Tenant submits 12-digit UPI Reference / UTR Number + optional proof note.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const rateLimit = checkRateLimit(req, { maxRequests: 30, windowMs: 60 * 1000, prefix: "invoice_utr" });
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "Too many UTR submission attempts. Please wait 1 minute." },
      { status: 429, headers: { "Retry-After": String(rateLimit.reset) } }
    );
  }

  try {
    const rentCycleId = params.id;
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { utrNumber, notes } = body;
    const amountPaid = body.amountPaid || body.amount;

    if (!rentCycleId || !utrNumber) {
      return NextResponse.json(
        { error: "Bad Request: Missing required fields (utrNumber)" },
        { status: 400 }
      );
    }

    const cleanUtr = String(utrNumber).trim();
    if (!UTR_REGEX.test(cleanUtr)) {
      return NextResponse.json(
        { error: "Invalid UTR format. Bank UTR / UPI Reference must be exactly 12 numeric digits." },
        { status: 400 }
      );
    }

    // Global UTR Uniqueness Guard
    const existingTx = await prisma.transaction.findFirst({
      where: {
        OR: [{ utrNumber: cleanUtr }, { transactionRef: cleanUtr }, { transactionRef: `UTR_${cleanUtr}` }],
      },
    });

    if (existingTx) {
      return NextResponse.json(
        {
          error: "Duplicate UTR: This 12-digit transaction reference has already been submitted.",
          utrNumber: cleanUtr,
        },
        { status: 409 }
      );
    }

    const rentCycle = await prisma.rentCycle.findUnique({
      where: { id: rentCycleId },
      include: { tenant: true, owner: true },
    });

    if (!rentCycle) {
      return NextResponse.json({ error: `Invoice '${rentCycleId}' not found` }, { status: 404 });
    }

    if (rentCycle.paymentStatus === "PAID") {
      return NextResponse.json({ error: "This invoice is already fully PAID" }, { status: 400 });
    }

    const balanceRemaining = Math.max(0, rentCycle.amountDue - rentCycle.amountPaid);
    const amount = typeof amountPaid === "number" && amountPaid > 0 ? amountPaid : balanceRemaining;

    const [createdTx, updatedCycle] = await prisma.$transaction([
      prisma.transaction.create({
        data: {
          rentCycleId: rentCycle.id,
          tenantId: rentCycle.tenantId,
          transactionRef: `UTR_${cleanUtr}`,
          utrNumber: cleanUtr,
          amount,
          paymentMethod: "UPI_DIRECT",
          status: "SUCCESS",
          verifiedByOwner: false,
          notes: typeof notes === "string" ? notes.trim().slice(0, 300) : undefined,
          paidAt: new Date(),
        },
      }),
      prisma.rentCycle.update({
        where: { id: rentCycle.id },
        data: {
          paymentStatus: "VERIFICATION_PENDING",
        },
      }),
    ]);

    try {
      await sendOwnerUTRClaimAlert({
        ownerEmail: rentCycle.owner.email,
        ownerPhone: rentCycle.owner.phone,
        ownerName: rentCycle.owner.name,
        tenantName: rentCycle.tenant.name,
        roomNo: rentCycle.tenant.roomNo,
        amountPaid: amount,
        utrNumber: cleanUtr,
        billingPeriod: rentCycle.billingPeriod,
      });
    } catch (notifyErr: any) {
      console.warn(`[invoices/submit-utr] Non-critical notification warning: ${notifyErr.message}`);
    }

    return NextResponse.json({
      success: true,
      message: "UTR reference submitted. Awaiting owner verification.",
      utrNumber: cleanUtr,
      transaction: createdTx,
      rentCycle: updatedCycle,
    });
  } catch (err: any) {
    console.error("[POST /api/invoices/[id]/submit-utr] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}
