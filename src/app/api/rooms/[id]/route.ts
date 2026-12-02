import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { updateRoom, deleteRoom } from "@/services/roomService";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: {
    id: string;
  };
}

const UpdateRoomSchema = z.object({
  roomNo: z.string().min(1).optional(),
  capacity: z.number().int().min(1).optional(),
  floor: z.string().optional(),
});

export async function PATCH(req: NextRequest, { params }: RouteParams) {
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

    const parsed = UpdateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateRoom(authUser.userId, params.id, parsed.data);
    return NextResponse.json({ message: "Room updated successfully", room: updated });
  } catch (error: any) {
    console.error(`[PATCH /api/rooms/${params.id}] Error:`, error);
    return NextResponse.json({ error: error.message || "Failed to update room" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const authUser = getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (authUser.role !== "OWNER") {
      return NextResponse.json({ error: "Forbidden: Owner role required" }, { status: 403 });
    }

    await deleteRoom(authUser.userId, params.id);
    return NextResponse.json({ message: "Room deleted successfully" });
  } catch (error: any) {
    console.error(`[DELETE /api/rooms/${params.id}] Error:`, error);
    return NextResponse.json({ error: error.message || "Failed to delete room" }, { status: 400 });
  }
}
