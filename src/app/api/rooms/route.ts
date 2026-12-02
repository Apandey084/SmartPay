import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/auth";
import { getRoomsWithOccupancy, createRoom } from "@/services/roomService";

export const dynamic = "force-dynamic";

const CreateRoomSchema = z.object({
  roomNo: z.string().min(1, "Room number is required"),
  capacity: z.number().int().min(1, "Capacity must be at least 1").default(1),
  floor: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let targetOwnerId = authUser.userId;
    if (authUser.role === "TENANT") {
      const tenantRecord = await prisma.tenant.findFirst({
        where: { OR: [{ userId: authUser.userId }, { email: authUser.email }] },
      });
      if (tenantRecord?.ownerId) {
        targetOwnerId = tenantRecord.ownerId;
      }
    }

    const rooms = await getRoomsWithOccupancy(targetOwnerId);
    return NextResponse.json({ data: rooms, total: rooms.length });
  } catch (error: any) {
    console.error("[GET /api/rooms] Error:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch rooms" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Owner role required" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = CreateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const room = await createRoom(authUser.userId, parsed.data);
    return NextResponse.json({ message: "Room created successfully", room }, { status: 201 });
  } catch (error: any) {
    console.error("[POST /api/rooms] Error:", error);
    const status = error.message?.includes("already exists") ? 409 : 400;
    return NextResponse.json({ error: error.message || "Failed to create room" }, { status });
  }
}
