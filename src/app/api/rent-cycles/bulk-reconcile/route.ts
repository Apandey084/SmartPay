import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { bulkReconcileRentCycles } from "@/services/bulkImportService";

export const dynamic = "force-dynamic";

const BulkReconcileSchema = z.object({
  records: z
    .array(
      z.object({
        rentCycleId: z.string().min(1),
        amountPaid: z.number().positive(),
        utrNumber: z.string().optional(),
        paymentMethod: z.enum(["UPI", "UPI_DIRECT", "BANK_TRANSFER", "CASH"]).optional(),
        notes: z.string().optional(),
      })
    )
    .default([]),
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

    const body = await req.json().catch(() => ({}));
    const parsed = BulkReconcileSchema.safeParse(body || {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.records.length === 0) {
      return NextResponse.json(
        {
          total: 0,
          successCount: 0,
          failedCount: 0,
          errors: [],
          message: "No reconciliation records provided",
        },
        { status: 200 }
      );
    }

    const results = await bulkReconcileRentCycles(authUser.userId, parsed.data.records);
    return NextResponse.json(results, { status: 200 });
  } catch (error: any) {
    console.error("[POST /api/rent-cycles/bulk-reconcile] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process bulk reconciliation" },
      { status: 500 }
    );
  }
}
