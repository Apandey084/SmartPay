import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = await getAuthUser(req);
    if (!authUser || authUser.role !== "OWNER") {
      return NextResponse.json(
        { error: "Unauthorized: Property Owner access required" },
        { status: 401 }
      );
    }

    const cycles = await prisma.rentCycle.findMany({
      where: { ownerId: authUser.id },
      include: {
        tenant: true,
        transactions: {
          orderBy: { paidAt: "desc" },
          take: 1,
        },
      },
      orderBy: [{ billingPeriod: "desc" }, { createdAt: "desc" }],
    });

    const headers = [
      "Tenant Name",
      "Room No",
      "Phone",
      "Email",
      "Billing Period",
      "Amount Due (INR)",
      "Amount Paid (INR)",
      "Balance Due (INR)",
      "Late Fee (INR)",
      "Payment Status",
      "Due Date",
      "Risk Tier",
      "Delay Probability (%)",
      "Latest Payment Method",
      "Transaction Ref",
      "Bank UTR Number",
      "Paid At",
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = cycles.map((c) => {
      const tx = c.transactions[0];
      const balance = c.balanceDue || Math.max(0, c.amountDue - c.amountPaid);
      const delayPct = Math.round((c.delayProbability || 0) * 100);
      const dueDateStr = new Date(c.dueDate).toISOString().split("T")[0];
      const paidAtStr = tx ? new Date(tx.paidAt).toISOString() : "";

      return [
        escapeCsv(c.tenant.name),
        escapeCsv(c.tenant.roomNo),
        escapeCsv(c.tenant.phone),
        escapeCsv(c.tenant.email || ""),
        escapeCsv(c.billingPeriod),
        c.amountDue,
        c.amountPaid,
        balance,
        c.lateFeeAmount || 0,
        escapeCsv(c.paymentStatus),
        escapeCsv(dueDateStr),
        escapeCsv(c.riskTier),
        delayPct,
        escapeCsv(tx ? tx.paymentMethod : "N/A"),
        escapeCsv(tx ? tx.transactionRef : "N/A"),
        escapeCsv(tx?.utrNumber || "N/A"),
        escapeCsv(paidAtStr),
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const filename = `SmartPay_Rent_Ledger_${new Date().toISOString().slice(0, 10)}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err: any) {
    console.error("[export-csv] Error:", err);
    return NextResponse.json(
      { error: "Failed to export CSV ledger", details: err.message },
      { status: 500 }
    );
  }
}
