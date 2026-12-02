import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Active session required" },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: authUser.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        ownerCode: true,
        isActive: true,
        upiId: true,
        upiDisplayName: true,
      },
    });

    if (!user || user.isActive === false) {
      return NextResponse.json(
        { error: "Account disabled or not found" },
        { status: 403 }
      );
    }

    return NextResponse.json({
      user,
      owner: user.role === "OWNER" ? user : null,
    });
  } catch (err) {
    return handleApiError(err, "GET /api/auth/token");
  }
}
