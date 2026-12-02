import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { checkRoomCapacityAvailable, getOrCreateRoom } from "@/services/roomService";
import { predictTenantRisk } from "@/services/mlService";

export const dynamic = "force-dynamic";

const ApproveSchema = z.object({
  tenantId: z.string().min(1, "tenantId is required"),
  action: z.enum(["APPROVE", "REJECT"]),
  roomNo: z.string().optional(),
  roomId: z.string().optional(),
  rentAmount: z.number().positive().optional(),
  dueDateDay: z.number().int().min(1).max(28).optional(),
  rejectionReason: z.string().optional(),
});

export async function POST(req: NextRequest) {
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

    const parsed = ApproveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { tenantId, action, roomNo, roomId, rentAmount, dueDateDay, rejectionReason } = parsed.data;

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { room: true },
    });

    if (!tenant || tenant.ownerId !== authUser.userId) {
      return NextResponse.json(
        { error: "Tenant not found or unauthorized" },
        { status: 404 }
      );
    }

    if (action === "REJECT") {
      const updated = await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          onboardingStatus: "REJECTED",
          status: "INACTIVE",
        },
      });

      return NextResponse.json({
        success: true,
        message: `Tenant request for ${tenant.name} has been rejected`,
        tenant: updated,
      });
    }

    // Action === APPROVE
    let targetRoomId = roomId || tenant.roomId;
    let targetRoomNo = roomNo || tenant.roomNo;

    if (roomNo && (!roomId || roomNo !== tenant.room?.roomNo)) {
      const room = await getOrCreateRoom(authUser.userId, roomNo.trim(), 2);
      targetRoomId = room.id;
      targetRoomNo = room.roomNo;
    }

    if (targetRoomId) {
      const capCheck = await checkRoomCapacityAvailable(targetRoomId, tenantId);
      if (!capCheck.available) {
        return NextResponse.json(
          { error: capCheck.reason || "Room has reached maximum bed capacity. Shift room or increase capacity." },
          { status: 400 }
        );
      }
    }

    const finalRentAmount = rentAmount || tenant.rentAmount;
    const finalDueDateDay = dueDateDay || tenant.dueDateDay;

    const approvedTenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        onboardingStatus: "APPROVED",
        status: "ACTIVE",
        lifecycleStatus: "ACTIVE",
        roomId: targetRoomId,
        roomNo: targetRoomNo,
        rentAmount: finalRentAmount,
        dueDateDay: finalDueDateDay,
      },
      include: { room: true },
    });

    // Generate initial RentCycle with ML Risk Prediction
    const now = new Date();
    const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dueDate = new Date(now.getFullYear(), now.getMonth(), finalDueDateDay);
    if (dueDate < now) {
      dueDate.setMonth(dueDate.getMonth() + 1);
    }

    let riskTier: "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK" = "LOW_RISK";
    let delayProbability = 0.05;

    try {
      const ml = await predictTenantRisk({
        tenant_id: approvedTenant.id,
        due_date_day: finalDueDateDay,
        rent_amount: finalRentAmount,
        historical_delays_count: 0,
        avg_delay_days: 0,
        payment_method: "UPI",
        tenant_tenure_months: 1,
        monthly_income_approx: Math.round(finalRentAmount * 3.5),
      });
      riskTier = ml.riskTier;
      delayProbability = ml.delayProbability;
    } catch {
      // ML service fallback
    }

    // Check if rent cycle already exists for this period
    let rentCycle = await prisma.rentCycle.findUnique({
      where: {
        tenantId_billingPeriod: {
          tenantId: approvedTenant.id,
          billingPeriod: currentPeriod,
        },
      },
    });

    if (!rentCycle) {
      rentCycle = await prisma.rentCycle.create({
        data: {
          tenantId: approvedTenant.id,
          ownerId: authUser.userId,
          billingPeriod: currentPeriod,
          amountDue: finalRentAmount,
          amountPaid: 0,
          dueDate,
          paymentStatus: "PENDING",
          riskTier,
          delayProbability,
        },
      });
    }

    return NextResponse.json({
      success: true,
      message: `Tenant ${approvedTenant.name} approved successfully into Room ${approvedTenant.roomNo}!`,
      tenant: approvedTenant,
      rentCycle,
    });
  } catch (error: any) {
    console.error("[POST /api/tenants/approve] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process tenant approval" },
      { status: 500 }
    );
  }
}
