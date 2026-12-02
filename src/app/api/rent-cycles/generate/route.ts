import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { generateRentCyclesForOwner } from "@/services/rentService";

export const dynamic = "force-dynamic";

const GenerateCyclesSchema = z.object({
  billingPeriod: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "billingPeriod must be in YYYY-MM format (e.g. 2026-11)")
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Missing or invalid Bearer token" },
        { status: 401 }
      );
    }

    let billingPeriod: string;
    try {
      const body = await req.json();
      const parsed = GenerateCyclesSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Validation failed", details: parsed.error.flatten() },
          { status: 400 }
        );
      }
      billingPeriod =
        parsed.data.billingPeriod || new Date().toISOString().slice(0, 7);
    } catch {
      // Body was empty or invalid JSON; default to current month
      billingPeriod = new Date().toISOString().slice(0, 7);
    }

    // Call rent service which coordinates ML risk scoring per tenant
    const result = await generateRentCyclesForOwner({
      ownerId: authUser.userId,
      billingPeriod,
    });

    // Compute risk tier distribution summary
    const riskSummary = {
      LOW_RISK: result.results.filter((r) => r.riskTier === "LOW_RISK").length,
      MEDIUM_RISK: result.results.filter((r) => r.riskTier === "MEDIUM_RISK").length,
      HIGH_RISK: result.results.filter((r) => r.riskTier === "HIGH_RISK").length,
    };

    return NextResponse.json({
      message: `Rent cycle generation complete for period ${billingPeriod}`,
      billingPeriod,
      totalTenants: result.totalTenants,
      generatedCount: result.generatedCount,
      skippedCount: result.skippedCount,
      riskSummary,
      data: result.results,
    });
  } catch (error: any) {
    console.error("[POST /api/rent-cycles/generate] Error:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}
