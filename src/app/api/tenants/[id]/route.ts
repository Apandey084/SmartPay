import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { updateTenant, hardDeleteTenant } from "@/services/tenantLifecycleService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

const UpdateTenantSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().min(10).optional(),
  email: z.string().email().optional(),
  rentAmount: z.number().positive().optional(),
  dueDateDay: z.number().int().min(1).max(31).optional(),
  roomId: z.string().optional(),
  roomNo: z.string().optional(),
});

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Missing or invalid Bearer token" },
        { status: 401 }
      );
    }

    const { id } = params;

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        room: true,
        rentCycles: {
          orderBy: { dueDate: "desc" },
          include: {
            transactions: {
              orderBy: { paidAt: "desc" },
            },
          },
        },
      },
    });

    if (!tenant) {
      return NextResponse.json(
        { error: "Tenant not found" },
        { status: 404 }
      );
    }

    // Verify ownership
    if (tenant.ownerId !== authUser.userId) {
      return NextResponse.json(
        { error: "Forbidden: You do not have access to this tenant profile" },
        { status: 403 }
      );
    }

    // Compute summary metrics for property manager dashboard
    const totalCycles = tenant.rentCycles.length;
    const paidCycles = tenant.rentCycles.filter((c) => c.paymentStatus === "PAID").length;
    const overdueCycles = tenant.rentCycles.filter((c) => c.paymentStatus === "OVERDUE").length;
    const totalBilled = tenant.rentCycles.reduce((sum, c) => sum + c.amountDue, 0);
    const totalPaid = tenant.rentCycles.reduce((sum, c) => sum + c.amountPaid, 0);

    const onTimeRate =
      totalCycles > 0 ? Number(((paidCycles / totalCycles) * 100).toFixed(1)) : 100.0;

    return NextResponse.json({
      tenant,
      analytics: {
        totalCycles,
        paidCycles,
        overdueCycles,
        totalBilled,
        totalPaid,
        balanceOutstanding: totalBilled - totalPaid,
        onTimeRatePercent: onTimeRate,
      },
    });
  } catch (error: any) {
    console.error(`[GET /api/tenants/${params.id}] Error:`, error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Owner authentication required" },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = UpdateTenantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateTenant(authUser.userId, params.id, parsed.data);
    return NextResponse.json({
      message: "Tenant updated successfully",
      tenant: updated,
    });
  } catch (error: any) {
    console.error(`[PATCH /api/tenants/${params.id}] Error:`, error);
    return NextResponse.json(
      { error: error.message || "Failed to update tenant" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Owner authentication required" },
        { status: 401 }
      );
    }

    const force = req.nextUrl.searchParams.get("force") === "true";
    const result = await hardDeleteTenant(authUser.userId, params.id, force);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error(`[DELETE /api/tenants/${params.id}] Error:`, error);
    return NextResponse.json(
      { error: error.message || "Failed to delete tenant" },
      { status: 400 }
    );
  }
}
