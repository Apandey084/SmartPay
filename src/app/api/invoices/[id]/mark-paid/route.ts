import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authUser = await getAuthUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Property Owner access required" },
        { status: 401 }
      );
    }

    const cycleId = params.id;
    if (!cycleId) {
      return NextResponse.json({ error: "Missing invoice ID" }, { status: 400 });
    }

    const cycle = await prisma.rentCycle.findUnique({
      where: { id: cycleId },
      include: { tenant: true, owner: true },
    });

    if (!cycle) {
      return NextResponse.json({ error: "Rent invoice not found" }, { status: 404 });
    }

    if (cycle.ownerId !== authUser.id) {
      return NextResponse.json({ error: "Forbidden: Not your property" }, { status: 403 });
    }

    let body: any = {};
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        body = await req.json();
      } catch {
        // default empty
      }
    }

    const balanceRemaining = Math.max(0, cycle.amountDue - cycle.amountPaid);
    const amountToRecord =
      typeof body.amountPaid === "number" && body.amountPaid > 0
        ? body.amountPaid
        : typeof body.amount === "number" && body.amount > 0
        ? body.amount
        : balanceRemaining;

    if (amountToRecord <= 0 && cycle.paymentStatus === "PAID") {
      return NextResponse.json(
        { error: "This invoice is already fully PAID", rentCycle: cycle },
        { status: 400 }
      );
    }

    const paymentMethod =
      body.paymentMethod === "BANK_TRANSFER"
        ? "BANK_TRANSFER"
        : body.paymentMethod === "UPI_DIRECT"
        ? "UPI_DIRECT"
        : "CASH";

    const customRef = body.transactionRef || body.refNo;
    const transactionRef = customRef ? String(customRef).trim() : `OFFLINE_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const paidAt = body.paidAt ? new Date(body.paidAt) : new Date();
    const notes = body.notes || `Offline payment recorded by owner (${paymentMethod})`;

    const newAmountPaid = cycle.amountPaid + amountToRecord;
    const newBalanceDue = Math.max(0, cycle.amountDue - newAmountPaid);
    const newStatus = newBalanceDue === 0 ? "PAID" : "PARTIAL";

    const [createdTx, updatedCycle] = await prisma.$transaction([
      prisma.transaction.create({
        data: {
          rentCycleId: cycle.id,
          tenantId: cycle.tenantId,
          transactionRef,
          utrNumber: body.utrNumber || null,
          amount: amountToRecord,
          paymentMethod,
          status: "SUCCESS",
          verifiedByOwner: true,
          notes,
          paidAt,
        },
      }),
      prisma.rentCycle.update({
        where: { id: cycle.id },
        data: {
          amountPaid: newAmountPaid,
          balanceDue: newBalanceDue,
          paymentStatus: newStatus,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message: `Payment of ₹${amountToRecord} recorded successfully via ${paymentMethod}`,
      rentCycle: updatedCycle,
      transaction: createdTx,
      receiptUrl: `/api/invoices/${cycle.id}/receipt`,
    });
  } catch (err: any) {
    console.error("[mark-paid] Error:", err);
    return NextResponse.json(
      { error: "Failed to record offline payment", details: err.message },
      { status: 500 }
    );
  }
}
