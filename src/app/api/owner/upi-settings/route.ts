import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { isValidUpiVpa, UPI_VPA_REGEX } from "@/lib/upi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized: Missing or invalid Bearer token" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Property Owner access required" }, { status: 403 });
    }

    const owner = await prisma.user.findUnique({
      where: { id: authUser.userId },
      select: { id: true, name: true, email: true, upiId: true, upiDisplayName: true },
    });

    if (!owner) {
      return NextResponse.json({ error: "Owner account not found" }, { status: 404 });
    }

    return NextResponse.json({
      upiId: owner.upiId || null,
      upiDisplayName: owner.upiDisplayName || owner.name,
      isConfigured: isValidUpiVpa(owner.upiId),
    });
  } catch (err: any) {
    console.error("[GET /api/owner/upi-settings] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized: Missing or invalid Bearer token" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Only Property Owners can configure UPI payout settings" }, { status: 403 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Bad Request: Empty or invalid JSON payload" }, { status: 400 });
    }

    const { upiId, upiDisplayName } = body;

    if (!upiId || typeof upiId !== "string" || !UPI_VPA_REGEX.test(upiId.trim())) {
      return NextResponse.json(
        {
          error: "Invalid UPI ID format. Expected format: username@bank (e.g., atul@okhdfcbank or 9876543210@paytm)",
        },
        { status: 400 }
      );
    }

    const cleanUpiId = upiId.trim().toLowerCase();
    const cleanDisplayName = upiDisplayName?.trim() || undefined;

    const updated = await prisma.user.update({
      where: { id: authUser.userId },
      data: {
        upiId: cleanUpiId,
        upiDisplayName: cleanDisplayName,
      },
      select: {
        id: true,
        name: true,
        upiId: true,
        upiDisplayName: true,
      },
    });

    return NextResponse.json({
      message: "Owner UPI payout configuration updated successfully",
      upiId: updated.upiId,
      upiDisplayName: updated.upiDisplayName || updated.name,
      isConfigured: true,
    });
  } catch (err: any) {
    console.error("[POST /api/owner/upi-settings] Error:", err);
    return NextResponse.json({ error: "Internal server error", details: err.message }, { status: 500 });
  }
}
