import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  sendPaymentReceiptNotification,
  sendTenantRejectionAlert,
} from "@/services/notificationService";

export const dynamic = "force-dynamic";

/**
 * GET: Retrieve all pending UTR claims awaiting Owner verification.
 */
export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized: Missing or invalid Bearer token" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Property Owner access required" }, { status: 403 });
    }

    const ownerId = authUser.userId;

    const pendingTransactions = await prisma.transaction.findMany({
      where: {
        verifiedByOwner: false,
        paymentMethod: "UPI_DIRECT",
        rentCycle: {
          ownerId,
          paymentStatus: "VERIFICATION_PENDING",
        },
      },
      include: {
        rentCycle: {
          include: {
            tenant: true,
          },
        },
      },
      orderBy: { paidAt: "desc" },
    });

    return NextResponse.json({
      totalPending: pendingTransactions.length,
      data: pendingTransactions.map((tx) => ({
        transactionId: tx.id,
        utrNumber: tx.utrNumber,
        transactionRef: tx.transactionRef,
        amount: tx.amount,
        paidAt: tx.paidAt,
        rentCycleId: tx.rentCycleId,
        billingPeriod: tx.rentCycle.billingPeriod,
        amountDue: tx.rentCycle.amountDue,
        tenantName: tx.rentCycle.tenant.name,
        tenantPhone: tx.rentCycle.tenant.phone,
        tenantEmail: tx.rentCycle.tenant.email,
        roomNo: tx.rentCycle.tenant.roomNo,
      })),
    });
  } catch (err: any) {
    console.error("[GET /api/payments/verify-utr] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}

/**
 * POST: 1-Click Approve or Reject UTR reconciliation.
 */
export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized: Missing or invalid Bearer token" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Only Property Owners can verify UTR claims" }, { status: 403 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { transactionId, action, rejectionReason } = body;

    if (!transactionId || !action || !["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        { error: "Bad Request: Missing or invalid parameters (transactionId, action: 'APPROVE' | 'REJECT')" },
        { status: 400 }
      );
    }

    // 1. Fetch Transaction with RentCycle and Tenant
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        rentCycle: {
          include: { tenant: true, owner: true },
        },
      },
    });

    if (!transaction) {
      return NextResponse.json({ error: `Transaction with ID '${transactionId}' not found` }, { status: 404 });
    }

    if (transaction.rentCycle.ownerId !== authUser.userId) {
      return NextResponse.json({ error: "Forbidden: You do not own this invoice" }, { status: 403 });
    }

    const rentCycle = transaction.rentCycle;
    const tenant = rentCycle.tenant;

    if (transaction.verifiedByOwner) {
      return NextResponse.json(
        { error: "Transaction has already been verified and reconciled" },
        { status: 400 }
      );
    }

    // 2. Action: APPROVE
    if (action === "APPROVE") {
      const newAmountPaid = Number((rentCycle.amountPaid + transaction.amount).toFixed(2));
      const isPaid = newAmountPaid >= rentCycle.amountDue;
      const newStatus = isPaid ? "PAID" : "PARTIAL";
      const paymentDate = new Date();

      const [updatedTx, updatedCycle] = await prisma.$transaction([
        prisma.transaction.update({
          where: { id: transaction.id },
          data: {
            verifiedByOwner: true,
            status: "SUCCESS",
            paidAt: paymentDate,
          },
        }),
        prisma.rentCycle.update({
          where: { id: rentCycle.id },
          data: {
            amountPaid: newAmountPaid,
            paymentStatus: newStatus,
            updatedAt: paymentDate,
          },
        }),
      ]);

      // Dispatch Official Digital Rent Receipt (WhatsApp + Nodemailer)
      try {
        await sendPaymentReceiptNotification({
          tenantName: tenant.name,
          tenantEmail: tenant.email,
          tenantPhone: tenant.phone,
          roomNo: tenant.roomNo,
          billingPeriod: rentCycle.billingPeriod,
          amountPaid: transaction.amount,
          totalPaid: updatedCycle.amountPaid,
          transactionRef: transaction.utrNumber || transaction.transactionRef,
          paidAt: paymentDate,
        });
      } catch (notifyErr: any) {
        console.warn(`[verify-utr] Receipt dispatch warning: ${notifyErr.message}`);
      }

      return NextResponse.json({
        message: "Direct UPI payment approved and verified successfully. Digital receipt dispatched.",
        action: "APPROVE",
        transactionId: updatedTx.id,
        utrNumber: updatedTx.utrNumber,
        rentCycleId: updatedCycle.id,
        amountPaid: updatedCycle.amountPaid,
        amountDue: updatedCycle.amountDue,
        paymentStatus: updatedCycle.paymentStatus,
        verifiedByOwner: true,
      });
    }

    // 3. Action: REJECT
    if (action === "REJECT") {
      const reason = rejectionReason?.trim() || "Payment credit not reflected in owner bank account.";

      // Revert RentCycle status back to PENDING (or PARTIAL if prior payments exist)
      const revertedStatus = rentCycle.amountPaid > 0 ? "PARTIAL" : "PENDING";

      // Delete the unverified transaction record to free up the UTR lock so tenant can resubmit
      await prisma.$transaction([
        prisma.transaction.delete({
          where: { id: transaction.id },
        }),
        prisma.rentCycle.update({
          where: { id: rentCycle.id },
          data: {
            paymentStatus: revertedStatus,
          },
        }),
      ]);

      // Notify Tenant of rejection reason
      try {
        await sendTenantRejectionAlert({
          tenantEmail: tenant.email,
          tenantPhone: tenant.phone,
          tenantName: tenant.name,
          roomNo: tenant.roomNo,
          amount: transaction.amount,
          utrNumber: transaction.utrNumber || transaction.transactionRef,
          rejectionReason: reason,
          billingPeriod: rentCycle.billingPeriod,
        });
      } catch (notifyErr: any) {
        console.warn(`[verify-utr] Rejection alert warning: ${notifyErr.message}`);
      }

      return NextResponse.json({
        message: "Transaction rejected. UTR lock released for tenant re-submission.",
        action: "REJECT",
        rejectionReason: reason,
        rentCycleId: rentCycle.id,
        paymentStatus: revertedStatus,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    console.error("[POST /api/payments/verify-utr] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}
