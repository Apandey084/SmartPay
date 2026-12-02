import prisma from "@/lib/prisma";
import { predictTenantRisk, TenantMetrics } from "./mlService";

export interface GenerateRentCyclesOptions {
  ownerId: string;
  billingPeriod: string; // e.g. "2026-11"
}

export interface RentCycleFilter {
  ownerId?: string;
  tenantId?: string;
  paymentStatus?: "PENDING" | "PAID" | "PARTIAL" | "OVERDUE";
  riskTier?: "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK";
  billingPeriod?: string;
  limit?: number;
  page?: number;
}

/**
 * Calculates tenant tenure in months based on leaseStart date.
 */
function calculateTenureMonths(leaseStart: Date): number {
  const now = new Date();
  const diffYears = now.getFullYear() - leaseStart.getFullYear();
  const diffMonths = now.getMonth() - leaseStart.getMonth();
  const totalMonths = diffYears * 12 + diffMonths;
  return Math.max(1, totalMonths);
}

/**
 * Core business service for generating monthly rent cycles with ML risk scores.
 */
export async function generateRentCyclesForOwner(
  options: GenerateRentCyclesOptions
) {
  const { ownerId, billingPeriod } = options;

  // 1. Fetch all ACTIVE, APPROVED tenants belonging to this owner
  const activeTenants = await prisma.tenant.findMany({
    where: {
      ownerId,
      status: "ACTIVE",
      lifecycleStatus: "ACTIVE",
      onboardingStatus: "APPROVED",
    },
    include: {
      rentCycles: {
        orderBy: { createdAt: "desc" },
        take: 12,
      },
      transactions: {
        take: 1,
        orderBy: { paidAt: "desc" },
      },
    },
  });

  if (!activeTenants.length) {
    return {
      totalTenants: 0,
      generatedCount: 0,
      skippedCount: 0,
      results: [],
    };
  }

  const [yearStr, monthStr] = billingPeriod.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1; // 0-indexed month

  const generatedRecords = [];
  let skippedCount = 0;

  for (const tenant of activeTenants) {
    // Check if rent cycle already exists for this tenant & billing period
    const existingCycle = await prisma.rentCycle.findUnique({
      where: {
        tenantId_billingPeriod: {
          tenantId: tenant.id,
          billingPeriod,
        },
      },
    });

    if (existingCycle) {
      skippedCount++;
      generatedRecords.push(existingCycle);
      continue;
    }

    // Compute metrics from historical rent cycles
    const pastCycles = tenant.rentCycles || [];
    const overdueCycles = pastCycles.filter(
      (c) => c.paymentStatus === "OVERDUE" || c.riskTier === "HIGH_RISK"
    );
    const historicalDelays = overdueCycles.length;

    // Estimate average delay duration in days
    const avgDelayDays =
      historicalDelays > 0 ? Number((historicalDelays * 3.5).toFixed(1)) : 0.0;

    const tenureMonths = calculateTenureMonths(new Date(tenant.leaseStart));

    // Approximate monthly income (standard rental underwriting: rent is ~25-35% of income)
    const approxIncome = Number((tenant.rentAmount * 3.4).toFixed(0));

    // Preferred payment method based on past transactions or default UPI
    const lastMethod = tenant.transactions[0]?.paymentMethod || "UPI";
    const mappedMethod =
      lastMethod === "BANK_TRANSFER"
        ? "Bank Transfer"
        : lastMethod === "CASH"
        ? "Cash"
        : "UPI";

    const metrics: TenantMetrics = {
      tenant_id: tenant.id,
      due_date_day: tenant.dueDateDay,
      rent_amount: tenant.rentAmount,
      historical_delays_count: historicalDelays,
      avg_delay_days: avgDelayDays,
      payment_method: mappedMethod,
      tenant_tenure_months: tenureMonths,
      monthly_income_approx: approxIncome,
    };

    // 2. Invoke Phase 1 Python ML Prediction Engine
    const prediction = await predictTenantRisk(metrics);

    // Calculate specific due date for this billing period
    // Handles variable month lengths (e.g. Feb 28/29, April 30)
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const resolvedDay = Math.min(tenant.dueDateDay, daysInMonth);
    const dueDate = new Date(year, month, resolvedDay, 23, 59, 59);

    // 3. Persist new RentCycle with attached prediction score
    const newCycle = await prisma.rentCycle.create({
      data: {
        tenantId: tenant.id,
        ownerId,
        billingPeriod,
        amountDue: tenant.rentAmount,
        amountPaid: 0,
        dueDate,
        paymentStatus: "PENDING",
        riskTier: prediction.riskTier,
        delayProbability: prediction.delayProbability,
      },
    });

    generatedRecords.push({
      ...newCycle,
      predictionMeta: {
        recommendedAction: prediction.recommendedAction,
        isFallback: prediction.isFallback,
      },
    });
  }

  return {
    totalTenants: activeTenants.length,
    generatedCount: generatedRecords.length - skippedCount,
    skippedCount,
    results: generatedRecords,
  };
}

/**
 * Query rent cycles with filtering and pagination.
 */
export async function getFilteredRentCycles(filter: RentCycleFilter) {
  const {
    ownerId,
    tenantId,
    paymentStatus,
    riskTier,
    billingPeriod,
    limit = 20,
    page = 1,
  } = filter;

  const whereClause: any = {};
  if (ownerId) whereClause.ownerId = ownerId;
  if (tenantId) whereClause.tenantId = tenantId;
  if (paymentStatus) whereClause.paymentStatus = paymentStatus;
  if (riskTier) whereClause.riskTier = riskTier;
  if (billingPeriod) whereClause.billingPeriod = billingPeriod;

  const skip = (Math.max(1, page) - 1) * limit;

  const [totalCount, cycles] = await Promise.all([
    prisma.rentCycle.count({ where: whereClause }),
    prisma.rentCycle.findMany({
      where: whereClause,
      include: {
        tenant: {
          select: {
            name: true,
            phone: true,
            email: true,
            roomNo: true,
            rentAmount: true,
          },
        },
        transactions: true,
      },
      orderBy: { dueDate: "desc" },
      skip,
      take: limit,
    }),
  ]);

  return {
    total: totalCount,
    page,
    limit,
    totalPages: Math.ceil(totalCount / limit),
    data: cycles,
  };
}

