import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { sendPaymentReceiptNotification } from "@/services/notificationService";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate Request
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return NextResponse.json(
        { error: "Unauthorized: Missing Authorization Bearer token" },
        { status: 401 }
      );
    }

    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or expired token" },
        { status: 401 }
      );
    }

    if (authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Forbidden: Only property owners can record manual cash payments" },
        { status: 403 }
      );
    }

    // 2. Parse & Validate Payload
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Bad Request: Empty or invalid JSON payload" },
        { status: 400 }
      );
    }

    const { rentCycleId, amountPaid, receivedDate, notes } = body;

    if (!rentCycleId || amountPaid === undefined || amountPaid === null) {
      return NextResponse.json(
        { error: "Bad Request: Missing required fields (rentCycleId, amountPaid)" },
        { status: 400 }
      );
    }

    const numericAmount = Number(amountPaid);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { error: "Bad Request: amountPaid must be a positive number greater than 0" },
        { status: 400 }
      );
    }

    // 3. Fetch Target RentCycle & Confirm Ownership
    const rentCycle = await prisma.rentCycle.findUnique({
      where: { id: rentCycleId },
      include: {
        tenant: true,
        owner: true,
      },
    });

    if (!rentCycle) {
      return NextResponse.json(
        { error: `RentCycle with ID '${rentCycleId}' not found` },
        { status: 404 }
      );
    }

    if (rentCycle.ownerId !== authUser.userId) {
      return NextResponse.json(
        { error: "Forbidden: You do not own the property or rent cycle for this tenant" },
        { status: 403 }
      );
    }

    if (rentCycle.paymentStatus === "PAID") {
      return NextResponse.json(
        { error: "Bad Request: This rent cycle is already fully PAID and settled" },
        { status: 400 }
      );
    }

    const remainingBalance = Number((rentCycle.amountDue - rentCycle.amountPaid).toFixed(2));

    // 4. Overpayment Validation Guard
    if (numericAmount > remainingBalance + 0.01) {
      return NextResponse.json(
        {
          error: `Bad Request: Amount paid (₹${numericAmount}) exceeds remaining balance due (₹${remainingBalance})`,
          remainingBalance,
          amountPaid: numericAmount,
        },
        { status: 400 }
      );
    }

    // 5. Generate Reference ID & Dates
    const paymentDate = receivedDate ? new Date(receivedDate) : new Date();
    const cleanRef = `CASH-${rentCycle.billingPeriod}-${Date.now().toString().slice(-6)}`;
    const newTotalPaid = Number((rentCycle.amountPaid + numericAmount).toFixed(2));
    const isFullyPaid = newTotalPaid >= rentCycle.amountDue - 0.01;
    const newStatus = isFullyPaid ? "PAID" : "PARTIAL";

    // 6. Atomic Ledger Execution
    const [createdTx, updatedCycle] = await prisma.$transaction([
      prisma.transaction.create({
        data: {
          rentCycleId: rentCycle.id,
          tenantId: rentCycle.tenantId,
          transactionRef: cleanRef,
          amount: numericAmount,
          paymentMethod: "CASH",
          status: "SUCCESS",
          verifiedByOwner: true,
          notes: notes?.trim() || "Handover cash payment recorded by owner",
          paidAt: paymentDate,
        },
      }),
      prisma.rentCycle.update({
        where: { id: rentCycle.id },
        data: {
          amountPaid: newTotalPaid,
          paymentStatus: newStatus,
          updatedAt: paymentDate,
        },
      }),
    ]);

    // 7. Dispatch Digital Cash Receipt (WhatsApp + Email)
    const receiptNumber = `RCP-${paymentDate.getFullYear()}${String(
      paymentDate.getMonth() + 1
    ).padStart(2, "0")}-${cleanRef.slice(-6).toUpperCase()}`;

    try {
      await sendPaymentReceiptNotification({
        tenantName: rentCycle.tenant.name,
        tenantEmail: rentCycle.tenant.email,
        tenantPhone: rentCycle.tenant.phone,
        roomNo: rentCycle.tenant.roomNo,
        billingPeriod: rentCycle.billingPeriod,
        amountPaid: numericAmount,
        totalPaid: newTotalPaid,
        transactionRef: cleanRef,
        paidAt: paymentDate,
        paymentMethod: "CASH (Handover)",
        notes: notes?.trim() || undefined,
      });
    } catch (notifyErr: any) {
      console.warn(`[record-cash] Notification warning: ${notifyErr.message}`);
    }

    return NextResponse.json(
      {
        message: isFullyPaid
          ? "Cash payment recorded. Rent cycle is now fully PAID."
          : `Partial cash payment of ₹${numericAmount} recorded successfully.`,
        rentCycle: {
          id: updatedCycle.id,
          billingPeriod: updatedCycle.billingPeriod,
          amountDue: updatedCycle.amountDue,
          amountPaid: updatedCycle.amountPaid,
          balanceRemaining: Math.max(0, updatedCycle.amountDue - updatedCycle.amountPaid),
          paymentStatus: updatedCycle.paymentStatus,
        },
        transaction: {
          id: createdTx.id,
          transactionRef: createdTx.transactionRef,
          amount: createdTx.amount,
          paymentMethod: createdTx.paymentMethod,
          verifiedByOwner: createdTx.verifiedByOwner,
          notes: createdTx.notes,
          paidAt: createdTx.paidAt,
        },
        receipt: {
          receiptNumber,
          transactionRef: cleanRef,
          amountPaid: numericAmount,
          totalPaid: newTotalPaid,
          balanceRemaining: Math.max(0, updatedCycle.amountDue - updatedCycle.amountPaid),
          status: newStatus,
          paidAt: paymentDate,
        },
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error("[POST /api/payments/record-cash] Error:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err.message },
      { status: 500 }
    );
  }
}

