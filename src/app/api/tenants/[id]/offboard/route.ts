import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { softOffboardTenant } from "@/services/tenantLifecycleService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Owner authentication required" },
        { status: 401 }
      );
    }

    const result = await softOffboardTenant(authUser.userId, params.id);
    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    console.error(`[POST /api/tenants/${params.id}/offboard] Error:`, error);
    return NextResponse.json(
      { error: error.message || "Failed to offboard tenant" },
      { status: 400 }
    );
  }
}
