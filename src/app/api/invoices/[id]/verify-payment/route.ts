import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  sendPaymentReceiptNotification,
  sendTenantRejectionAlert,
} from "@/services/notificationService";

export const dynamic = "force-dynamic";

/**
 * POST /api/invoices/[id]/verify-payment
 * Owner approves or rejects a pending UTR submission on an invoice.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized: Missing or invalid Bearer token" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Only Property Owners can verify payments" }, { status: 403 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { action, transactionId, rejectionReason } = body;
    if (!action || !["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        { error: "Bad Request: action must be 'APPROVE' or 'REJECT'" },
        { status: 400 }
      );
    }

    const rentCycle = await prisma.rentCycle.findUnique({
      where: { id: params.id },
      include: { tenant: true, owner: true },
    });

    if (!rentCycle) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    if (rentCycle.ownerId !== authUser.userId) {
      return NextResponse.json({ error: "Forbidden: You do not own this invoice" }, { status: 403 });
    }

    const transaction = transactionId
      ? await prisma.transaction.findFirst({
          where: { id: transactionId, rentCycleId: rentCycle.id },
        })
      : await prisma.transaction.findFirst({
          where: {
            rentCycleId: rentCycle.id,
            verifiedByOwner: false,
            paymentMethod: "UPI_DIRECT",
          },
          orderBy: { paidAt: "desc" },
        });

    if (!transaction) {
      return NextResponse.json({ error: "No pending UTR transaction found for this invoice" }, { status: 404 });
    }

    if (transaction.verifiedByOwner) {
      return NextResponse.json({ error: "Transaction has already been verified" }, { status: 400 });
    }

    const tenant = rentCycle.tenant;

    if (action === "APPROVE") {
      const newAmountPaid = Number((rentCycle.amountPaid + transaction.amount).toFixed(2));
      const balanceDue = Number(Math.max(0, rentCycle.amountDue - newAmountPaid).toFixed(2));
      const newStatus = balanceDue <= 0 ? "PAID" : "PARTIAL";
      const paymentDate = new Date();

      const [updatedTx, updatedCycle] = await prisma.$transaction([
        prisma.transaction.update({
          where: { id: transaction.id },
          data: {
            verifiedByOwner: true,
            status: "SUCCESS",
          },
        }),
        prisma.rentCycle.update({
          where: { id: rentCycle.id },
          data: {
            amountPaid: newAmountPaid,
            balanceDue,
            paymentStatus: newStatus,
          },
        }),
      ]);

      try {
        await sendPaymentReceiptNotification({
          tenantEmail: tenant.email,
          tenantPhone: tenant.phone,
          tenantName: tenant.name,
          roomNo: tenant.roomNo,
          amountPaid: transaction.amount,
          totalPaid: updatedCycle.amountPaid,
          transactionRef: transaction.utrNumber || transaction.transactionRef,
          billingPeriod: rentCycle.billingPeriod,
          paidAt: paymentDate,
        });
      } catch (notifyErr: any) {
        console.warn(`[verify-payment] Non-critical receipt warning: ${notifyErr.message}`);
      }

      return NextResponse.json({
        success: true,
        message: `UTR ${transaction.utrNumber} verified and approved!`,
        utrNumber: transaction.utrNumber,
        transaction: updatedTx,
        rentCycle: updatedCycle,
        receiptUrl: `/api/invoices/${rentCycle.id}/receipt`,
      });
    }

    const restoredStatus = rentCycle.amountPaid > 0 ? "PARTIAL" : "PENDING";
    const reason = rejectionReason || "UTR reference did not match owner bank statement";

    const [rejectedTx, restoredCycle] = await prisma.$transaction([
      prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          status: "FAILED",
          rejectionReason: reason,
          verifiedByOwner: false,
        },
      }),
      prisma.rentCycle.update({
        where: { id: rentCycle.id },
        data: {
          paymentStatus: restoredStatus,
        },
      }),
    ]);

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
      console.warn(`[verify-payment] Non-critical rejection alert warning: ${notifyErr.message}`);
    }

    return NextResponse.json({
      success: true,
      message: "UTR claim rejected. Tenant has been notified.",
      transaction: rejectedTx,
      rentCycle: restoredCycle,
    });
  } catch (err: any) {
    console.error("[POST /api/invoices/[id]/verify-payment] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}
