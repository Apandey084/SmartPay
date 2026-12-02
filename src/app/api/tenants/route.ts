import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { checkRoomCapacityAvailable, getOrCreateRoom } from "@/services/roomService";

export const dynamic = "force-dynamic";

const CreateTenantSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters long"),
  phone: z.string().min(10, "Phone number must be at least 10 digits"),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  roomNo: z.string().min(1, "Room number is required"),
  roomId: z.string().optional(),
  rentAmount: z.number().positive("Rent amount must be greater than 0"),
  dueDateDay: z.number().int().min(1).max(31, "Due date day must be between 1 and 31"),
  leaseStart: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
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

    let body: any;
    try {
      body = await req.json();
    } catch (err) {
      return NextResponse.json(
        { error: "Bad Request: Empty or invalid JSON payload" },
        { status: 400 }
      );
    }

    const parsed = CreateTenantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      name,
      phone,
      email,
      roomNo,
      roomId,
      rentAmount,
      dueDateDay,
      leaseStart,
      status,
    } = parsed.data;

    const leaseStartDate = new Date(leaseStart);

    // Get or create room
    let targetRoomId = roomId;
    let targetRoomNo = roomNo.trim();

    if (targetRoomId) {
      const room = await prisma.room.findUnique({ where: { id: targetRoomId } });
      if (room) targetRoomNo = room.roomNo;
    } else {
      const room = await getOrCreateRoom(authUser.userId, targetRoomNo, 2);
      targetRoomId = room.id;
    }

    // Capacity validation
    if (targetRoomId) {
      const capCheck = await checkRoomCapacityAvailable(targetRoomId);
      if (!capCheck.available) {
        return NextResponse.json(
          { error: capCheck.reason || "Room capacity limit reached" },
          { status: 400 }
        );
      }
    }

    const tenant = await prisma.tenant.create({
      data: {
        ownerId: authUser.userId,
        roomId: targetRoomId || null,
        name,
        phone,
        email: email || null,
        roomNo: targetRoomNo,
        rentAmount,
        dueDateDay,
        leaseStart: leaseStartDate,
        status,
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
      include: {
        room: true,
      },
    });

    return NextResponse.json(
      {
        message: "Tenant created successfully",
        tenant,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("[POST /api/tenants] Error:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Unauthorized: Missing or invalid Bearer token" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10)));
    const statusFilter = searchParams.get("status") as "ACTIVE" | "INACTIVE" | null;
    const lifecycleFilter = searchParams.get("lifecycleStatus") as "ACTIVE" | "OFFBOARDED" | null;
    const onboardingFilter = searchParams.get("onboardingStatus") as "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | null;
    const search = searchParams.get("search")?.trim();

    const where: any =
      authUser.role === "TENANT"
        ? { OR: [{ userId: authUser.userId }, { email: authUser.email }] }
        : { ownerId: authUser.userId };

    if (statusFilter && ["ACTIVE", "INACTIVE"].includes(statusFilter)) {
      where.status = statusFilter;
    }

    if (lifecycleFilter && ["ACTIVE", "OFFBOARDED"].includes(lifecycleFilter)) {
      where.lifecycleStatus = lifecycleFilter;
    }

    if (onboardingFilter && ["PENDING_APPROVAL", "APPROVED", "REJECTED"].includes(onboardingFilter)) {
      where.onboardingStatus = onboardingFilter;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { roomNo: { contains: search, mode: "insensitive" } },
        { phone: { contains: search } },
        { email: { contains: search, mode: "insensitive" } },
      ];
    }

    const skip = (page - 1) * limit;

    const [total, tenants] = await Promise.all([
      prisma.tenant.count({ where }),
      prisma.tenant.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          room: true,
          _count: {
            select: { rentCycles: true, transactions: true },
          },
        },
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: tenants,
    });
  } catch (error: any) {
    console.error("[GET /api/tenants] Error:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}
