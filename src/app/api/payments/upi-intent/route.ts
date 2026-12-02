import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { buildUpiPaymentUri, isValidUpiVpa } from "@/lib/upi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { rentCycleId } = body;
    if (!rentCycleId) {
      return NextResponse.json({ error: "Missing required field: rentCycleId" }, { status: 400 });
    }

    return await generateIntentForCycle(rentCycleId);
  } catch (err: any) {
    console.error("[POST /api/payments/upi-intent] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const rentCycleId = req.nextUrl.searchParams.get("rentCycleId");
    if (!rentCycleId) {
      return NextResponse.json({ error: "Missing query parameter: rentCycleId" }, { status: 400 });
    }

    return await generateIntentForCycle(rentCycleId);
  } catch (err: any) {
    console.error("[GET /api/payments/upi-intent] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}

async function generateIntentForCycle(rentCycleId: string) {
  const rentCycle = await prisma.rentCycle.findUnique({
    where: { id: rentCycleId },
    include: {
      tenant: true,
      owner: true,
    },
  });

  if (!rentCycle) {
    return NextResponse.json({ error: `RentCycle with ID '${rentCycleId}' not found` }, { status: 404 });
  }

  const owner = rentCycle.owner;
  if (!isValidUpiVpa(owner.upiId)) {
    return NextResponse.json(
      {
        error:
          "Property Owner has not configured a valid direct UPI payout ID yet. Please notify management to set their UPI ID in Owner Settings.",
        isOwnerUpiConfigured: false,
      },
      { status: 400 }
    );
  }

  const balanceDue = Number(Math.max(0, rentCycle.amountDue - rentCycle.amountPaid).toFixed(2));
  const payeeName = owner.upiDisplayName || owner.name || "SmartPay Property Owner";
  const transactionRef = `SP-${rentCycle.billingPeriod.replace("-", "")}-${rentCycle.id.slice(-6).toUpperCase()}`;
  const referenceNote = `SmartPay-${rentCycle.billingPeriod}-${rentCycle.tenant.roomNo}`;

  const intent = buildUpiPaymentUri({
    payeeVpa: owner.upiId!,
    payeeName,
    amount: balanceDue,
    transactionRef,
    transactionNote: referenceNote,
  });

  return NextResponse.json({
    rentCycleId: rentCycle.id,
    upiUri: intent.upiUri,
    upiUrl: intent.upiUri,
    upiId: intent.payeeVpa,
    payeeName: intent.payeeName,
    transactionRef: intent.transactionRef,
    appLinks: intent.appLinks,
    amount: balanceDue,
    referenceNote,
    billingPeriod: rentCycle.billingPeriod,
    roomNo: rentCycle.tenant.roomNo,
    tenantName: rentCycle.tenant.name,
    isOwnerUpiConfigured: true,
  });
}
