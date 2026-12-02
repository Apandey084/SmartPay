import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/demo-seed
 * Idempotently ensures demo Owner and Tenant accounts + sample room/invoice exist
 * so 1-click Demo Owner & Demo Tenant buttons always work even on a fresh database.
 */
export async function POST() {
  try {
    const ownerPass = await hashPassword("Owner@1234");
    const tenantPass = await hashPassword("Tenant@1234");

    const owner = await prisma.user.upsert({
      where: { email: "owner@smartpay.demo" },
      update: { isActive: true },
      create: {
        name: "Atul Pandey",
        email: "owner@smartpay.demo",
        phone: "9876500000",
        passwordHash: ownerPass,
        role: "OWNER",
        ownerCode: "SP-ATUL-2026",
        upiId: "atul.estates@okhdfcbank",
        upiDisplayName: "Atul Estates PG & Hostels",
        panNumber: "ABCPA1234F",
        propertyAddress: "42, Koramangala 4th Block, Bengaluru 560034",
        isActive: true,
      },
    });

    const room102 = await prisma.room.upsert({
      where: { ownerId_roomNo: { ownerId: owner.id, roomNo: "Room-102" } },
      update: {},
      create: {
        ownerId: owner.id,
        roomNo: "Room-102",
        capacity: 3,
        floor: "1st Floor",
      },
    });

    const amitUser = await prisma.user.upsert({
      where: { email: "amit@smartpay.demo" },
      update: { isActive: true },
      create: {
        name: "Amitabh Das",
        email: "amit@smartpay.demo",
        phone: "9876543212",
        passwordHash: tenantPass,
        role: "TENANT",
        isActive: true,
      },
    });

    let amitTenant = await prisma.tenant.findFirst({ where: { email: "amit@smartpay.demo" } });
    if (!amitTenant) {
      amitTenant = await prisma.tenant.create({
        data: {
          ownerId: owner.id,
          roomId: room102.id,
          userId: amitUser.id,
          name: "Amitabh Das",
          email: "amit@smartpay.demo",
          phone: "9876543212",
          roomNo: "Room-102",
          rentAmount: 9000,
          dueDateDay: 5,
          billingDay: 5,
          gracePeriodDays: 3,
          lateFeeType: "FIXED",
          lateFeeValue: 250,
          securityDeposit: 18000,
          leaseStart: new Date(2026, 1, 1),
          status: "ACTIVE",
          onboardingStatus: "APPROVED",
          lifecycleStatus: "ACTIVE",
        },
      });
    }

    const now = new Date();
    const billingPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dueDate = new Date(now.getFullYear(), now.getMonth(), 5, 23, 59, 59);

    await prisma.rentCycle.upsert({
      where: {
        tenantId_billingPeriod: {
          tenantId: amitTenant.id,
          billingPeriod,
        },
      },
      update: {},
      create: {
        tenantId: amitTenant.id,
        ownerId: owner.id,
        billingPeriod,
        amountDue: 9000,
        amountPaid: 0,
        balanceDue: 9000,
        dueDate,
        paymentStatus: "PENDING",
        riskTier: "HIGH_RISK",
        delayProbability: 0.82,
      },
    });

    return NextResponse.json({ success: true, message: "Demo records ready" });
  } catch (err) {
    return handleApiError(err, "POST /api/auth/demo-seed");
  }
}
