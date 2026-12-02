import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  dispatchRiskAwareReminder,
  evaluateNotificationSchedule,
} from "@/services/notificationService";

export const dynamic = "force-dynamic";

/**
 * Automated Cron Route for Scheduled Rent Reminders.
 * Compatible with Vercel Cron, QStash, or standard HTTP cron triggers.
 */
export async function GET(req: NextRequest) {
  return handleCronTrigger(req);
}

export async function POST(req: NextRequest) {
  return handleCronTrigger(req);
}

async function handleCronTrigger(req: NextRequest) {
  // 1. Authorization check via CRON_SECRET or authenticated Owner session
  const expectedSecret = process.env.CRON_SECRET || "smartpay_cron_secret_auth_2026";
  const authHeader = req.headers.get("authorization");
  const cronHeader = req.headers.get("x-cron-secret");
  const providedToken = authHeader?.startsWith("Bearer ")
    ? authHeader.substring(7)
    : cronHeader || req.nextUrl.searchParams.get("key");

  const authUser = getAuthenticatedUser(req);
  const isOwner = authUser?.role === "OWNER";
  const isSecretMatch = Boolean(providedToken && providedToken === expectedSecret);

  if (!isOwner && !isSecretMatch) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing CRON_SECRET or Owner session" },
      { status: 401 }
    );
  }

  try {
    const now = new Date();

    // 2. Scan all RentCycles with PENDING or PARTIAL status for active, approved tenants
    const pendingCycles = await prisma.rentCycle.findMany({
      where: {
        paymentStatus: {
          in: ["PENDING", "PARTIAL"],
        },
        tenant: {
          lifecycleStatus: "ACTIVE",
          onboardingStatus: "APPROVED",
        },
      },
      include: {
        tenant: true,
      },
      orderBy: { dueDate: "asc" },
    });

    const evaluatedResults = [];
    let dispatchedCount = 0;
    const tierCounts = {
      HIGH_RISK: 0,
      MEDIUM_RISK: 0,
      LOW_RISK: 0,
    };

    for (const cycle of pendingCycles) {
      const dueDate = new Date(cycle.dueDate);

      // Calculate daysUntilDue
      // Positive number: days in the future until due
      // 0: due today
      // Negative: overdue
      const diffTime = dueDate.getTime() - now.getTime();
      const daysUntilDue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const evaluation = evaluateNotificationSchedule(cycle.riskTier, daysUntilDue);

      if (evaluation.shouldNotify) {
        dispatchedCount++;
        tierCounts[cycle.riskTier]++;

        const dispatchResult = await dispatchRiskAwareReminder({
          tenantName: cycle.tenant.name,
          tenantPhone: cycle.tenant.phone,
          tenantEmail: cycle.tenant.email,
          roomNo: cycle.tenant.roomNo,
          billingPeriod: cycle.billingPeriod,
          amountDue: cycle.amountDue,
          balanceRemaining: Math.max(0, cycle.amountDue - cycle.amountPaid),
          dueDate,
          daysUntilDue,
          riskTier: cycle.riskTier,
          delayProbability: cycle.delayProbability,
        });

        evaluatedResults.push({
          rentCycleId: cycle.id,
          tenantName: cycle.tenant.name,
          roomNo: cycle.tenant.roomNo,
          daysUntilDue,
          riskTier: cycle.riskTier,
          frequencyLabel: evaluation.frequencyLabel,
          channels: evaluation.channels,
          dispatched: true,
          whatsappSuccess: Boolean(dispatchResult.whatsappResult?.success),
          emailSuccess: Boolean(dispatchResult.emailResult?.success),
        });
      } else {
        evaluatedResults.push({
          rentCycleId: cycle.id,
          tenantName: cycle.tenant.name,
          roomNo: cycle.tenant.roomNo,
          daysUntilDue,
          riskTier: cycle.riskTier,
          frequencyLabel: "NONE",
          channels: [],
          dispatched: false,
          reason: evaluation.reason,
        });
      }
    }

    return NextResponse.json({
      message: "Automated risk-aware cron scan executed successfully",
      timestamp: now.toISOString(),
      totalCyclesEvaluated: pendingCycles.length,
      remindersDispatched: dispatchedCount,
      breakdownByRiskTier: tierCounts,
      records: evaluatedResults,
    });
  } catch (err: any) {
    console.error("[cron/reminders] Error:", err);
    return NextResponse.json(
      { error: "Internal server error during reminder cron execution", details: err.message },
      { status: 500 }
    );
  }
}

