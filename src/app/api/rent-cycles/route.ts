import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { getFilteredRentCycles } from "@/services/rentService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Missing or invalid Bearer token" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const billingPeriod = searchParams.get("billingPeriod") || undefined;
    const paymentStatus = (searchParams.get("status") || undefined) as any;
    const riskTier = (searchParams.get("riskTier") || undefined) as any;
    const tenantId = searchParams.get("tenantId") || undefined;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));

    let filterOwnerId: string | undefined = authUser.userId;
    let filterTenantId: string | undefined = tenantId;

    if (authUser.role === "TENANT") {
      filterOwnerId = undefined;
      const tenantRecord = await prisma.tenant.findFirst({
        where: { OR: [{ userId: authUser.userId }, { email: authUser.email }] },
      });
      filterTenantId = tenantRecord?.id || "000000000000000000000000";
    }

    const result = await getFilteredRentCycles({
      ownerId: filterOwnerId,
      billingPeriod,
      paymentStatus,
      riskTier,
      tenantId: filterTenantId,
      page,
      limit,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error("[GET /api/rent-cycles] Error:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}
