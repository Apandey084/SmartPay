import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { sendOwnerUTRClaimAlert } from "@/services/notificationService";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const UTR_REGEX = /^\d{12}$/;

export async function POST(req: NextRequest) {
  const rateLimit = checkRateLimit(req, { maxRequests: 30, windowMs: 60 * 1000, prefix: "payment_utr" });
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "Too many UTR submission attempts. Please wait 1 minute." },
      { status: 429, headers: { "Retry-After": String(rateLimit.reset) } }
    );
  }
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { rentCycleId, utrNumber } = body;
    const amountPaid = body.amountPaid || body.amount;

    if (!rentCycleId || !utrNumber) {
      return NextResponse.json(
        { error: "Bad Request: Missing required fields (rentCycleId, utrNumber)" },
        { status: 400 }
      );
    }

    const cleanUtr = String(utrNumber).trim();

    // 1. Strict 12-Digit Numeric UTR Validation Guard
    if (!UTR_REGEX.test(cleanUtr)) {
      return NextResponse.json(
        {
          error: "Invalid UTR format. Bank UTR / UPI Reference must be exactly 12 numeric digits.",
        },
        { status: 400 }
      );
    }

    // 2. Anti-Fraud Idempotency Guard: Ensure UTR has never been submitted before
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

    // 3. Find target RentCycle
    const rentCycle = await prisma.rentCycle.findUnique({
      where: { id: rentCycleId },
      include: { tenant: true, owner: true },
    });

    if (!rentCycle) {
      return NextResponse.json({ error: `RentCycle with ID '${rentCycleId}' not found` }, { status: 404 });
    }

    if (rentCycle.paymentStatus === "PAID") {
      return NextResponse.json({ error: "This rent cycle is already fully PAID" }, { status: 400 });
    }

    const balanceRemaining = Math.max(0, rentCycle.amountDue - rentCycle.amountPaid);
    const amount = typeof amountPaid === "number" && amountPaid > 0 ? amountPaid : balanceRemaining;

    // 4. Create Transaction & Transition RentCycle to VERIFICATION_PENDING atomically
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

    // 5. Notify Owner via Email and WhatsApp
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
      console.warn(`[submit-utr] Non-critical notification warning: ${notifyErr.message}`);
    }

    return NextResponse.json(
      {
        message: "UTR submitted successfully. Awaiting Owner 1-click verification.",
        transactionId: createdTx.id,
        transactionRef: createdTx.transactionRef,
        transaction: createdTx,
        utrNumber: cleanUtr,
        amountPaid: amount,
        paymentStatus: updatedCycle.paymentStatus,
        rentCycleId: updatedCycle.id,
        rentCycle: updatedCycle,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[POST /api/payments/submit-utr] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}

