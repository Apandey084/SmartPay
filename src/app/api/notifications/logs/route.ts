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

    const url = new URL(req.url);
    const limit = parseInt(url.searchParams.get("limit") || "20", 10);

    const logs = await prisma.notificationLog.findMany({
      where: {
        rentCycle: {
          ownerId: authUser.id,
        },
      },
      include: {
        rentCycle: {
          include: {
            tenant: {
              select: { name: true, roomNo: true, phone: true, email: true },
            },
          },
        },
      },
      orderBy: { sentAt: "desc" },
      take: Math.min(limit, 100),
    });

    return NextResponse.json({
      success: true,
      data: logs,
      total: logs.length,
    });
  } catch (err: any) {
    console.error("[notifications-logs] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch notification logs", details: err.message },
      { status: 500 }
    );
  }
}
