import prisma from "@/lib/prisma";

export type OccupancyStatus = "VACANT" | "PARTIAL" | "FULL";

export interface RoomOccupancyInfo {
  id: string;
  ownerId: string;
  roomNo: string;
  capacity: number;
  floor: string | null;
  createdAt: Date;
  updatedAt: Date;
  occupiedBeds: number;
  vacantBeds: number;
  occupancyStatus: OccupancyStatus;
  occupancyLabel: string;
  roommates: Array<{
    id: string;
    name: string;
    phone: string;
    email: string | null;
    rentAmount: number;
    dueDateDay: number;
    leaseStart: Date;
    riskTier: string;
    delayProbability: number;
    onboardingStatus: string;
    lifecycleStatus: string;
  }>;
}

/**
 * Compute live occupancy per room for an owner in a single aggregated Prisma query (zero N+1).
 */
export async function getRoomsWithOccupancy(ownerId: string): Promise<RoomOccupancyInfo[]> {
  const rooms = await prisma.room.findMany({
    where: { ownerId },
    include: {
      tenants: {
        where: {
          lifecycleStatus: "ACTIVE",
          onboardingStatus: "APPROVED",
        },
        include: {
          rentCycles: {
            orderBy: { dueDate: "desc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { roomNo: "asc" },
  });

  return rooms.map((room) => {
    const occupiedBeds = room.tenants.length;
    const capacity = Math.max(1, room.capacity);
    const vacantBeds = Math.max(0, capacity - occupiedBeds);

    let occupancyStatus: OccupancyStatus = "VACANT";
    let occupancyLabel = `0/${capacity} Beds (Vacant)`;

    if (occupiedBeds >= capacity) {
      occupancyStatus = "FULL";
      occupancyLabel = `${occupiedBeds}/${capacity} Beds Filled (Full)`;
    } else if (occupiedBeds > 0) {
      occupancyStatus = "PARTIAL";
      occupancyLabel = `${occupiedBeds}/${capacity} Beds Filled (${vacantBeds} Vacant)`;
    }

    const roommates = room.tenants.map((t) => {
      const latestCycle = t.rentCycles[0];
      return {
        id: t.id,
        name: t.name,
        phone: t.phone,
        email: t.email,
        rentAmount: t.rentAmount,
        dueDateDay: t.dueDateDay,
        leaseStart: t.leaseStart,
        riskTier: latestCycle?.riskTier || "LOW_RISK",
        delayProbability: latestCycle?.delayProbability || 0,
        onboardingStatus: t.onboardingStatus,
        lifecycleStatus: t.lifecycleStatus,
      };
    });

    return {
      id: room.id,
      ownerId: room.ownerId,
      roomNo: room.roomNo,
      capacity,
      floor: room.floor,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      occupiedBeds,
      vacantBeds,
      occupancyStatus,
      occupancyLabel,
      roommates,
    };
  });
}

/**
 * Validate bed capacity before assigning or moving a tenant into a room.
 */
export async function checkRoomCapacityAvailable(
  roomId: string,
  excludeTenantId?: string
): Promise<{ available: boolean; room: any; occupied: number; capacity: number; reason?: string }> {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      tenants: {
        where: {
          lifecycleStatus: "ACTIVE",
          onboardingStatus: "APPROVED",
          ...(excludeTenantId ? { id: { not: excludeTenantId } } : {}),
        },
      },
    },
  });

  if (!room) {
    return { available: false, room: null, occupied: 0, capacity: 0, reason: "Room not found" };
  }

  const occupied = room.tenants.length;
  const capacity = room.capacity;
  const available = occupied < capacity;

  return {
    available,
    room,
    occupied,
    capacity,
    reason: available
      ? undefined
      : `Room ${room.roomNo} is full (${occupied}/${capacity} beds occupied). Increase room capacity or select another room.`,
  };
}

/**
 * Create a new room for an owner.
 */
export async function createRoom(ownerId: string, data: { roomNo: string; capacity?: number; floor?: string }) {
  const roomNo = data.roomNo.trim();
  const capacity = Math.max(1, data.capacity || 1);
  const floor = data.floor?.trim() || null;

  const existing = await prisma.room.findUnique({
    where: {
      ownerId_roomNo: {
        ownerId,
        roomNo,
      },
    },
  });

  if (existing) {
    throw new Error(`Room ${roomNo} already exists for this property`);
  }

  return prisma.room.create({
    data: {
      ownerId,
      roomNo,
      capacity,
      floor,
    },
  });
}

/**
 * Find or auto-provision a Room for an owner.
 */
export async function getOrCreateRoom(ownerId: string, roomNo: string, capacity = 2, floor = "1st Floor") {
  const cleanRoomNo = roomNo.trim();
  let room = await prisma.room.findUnique({
    where: {
      ownerId_roomNo: {
        ownerId,
        roomNo: cleanRoomNo,
      },
    },
  });

  if (!room) {
    room = await prisma.room.create({
      data: {
        ownerId,
        roomNo: cleanRoomNo,
        capacity: Math.max(1, capacity),
        floor,
      },
    });
  }

  return room;
}

/**
 * Update an existing room (capacity, floor, roomNo).
 */
export async function updateRoom(
  ownerId: string,
  roomId: string,
  data: { roomNo?: string; capacity?: number; floor?: string }
) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      tenants: {
        where: {
          lifecycleStatus: "ACTIVE",
          onboardingStatus: "APPROVED",
        },
      },
    },
  });

  if (!room || room.ownerId !== ownerId) {
    throw new Error("Room not found or unauthorized");
  }

  if (data.capacity !== undefined) {
    const newCap = Math.max(1, data.capacity);
    const activeCount = room.tenants.length;
    if (newCap < activeCount) {
      throw new Error(
        `Cannot reduce capacity to ${newCap}. Room currently has ${activeCount} active roommates.`
      );
    }
  }

  if (data.roomNo && data.roomNo.trim() !== room.roomNo) {
    const existing = await prisma.room.findUnique({
      where: {
        ownerId_roomNo: {
          ownerId,
          roomNo: data.roomNo.trim(),
        },
      },
    });
    if (existing) {
      throw new Error(`Room ${data.roomNo.trim()} already exists for this property`);
    }
  }

  return prisma.room.update({
    where: { id: roomId },
    data: {
      ...(data.roomNo ? { roomNo: data.roomNo.trim() } : {}),
      ...(data.capacity ? { capacity: Math.max(1, data.capacity) } : {}),
      ...(data.floor !== undefined ? { floor: data.floor ? data.floor.trim() : null } : {}),
    },
  });
}

/**
 * Delete a room if no active tenants occupy it.
 */
export async function deleteRoom(ownerId: string, roomId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      tenants: {
        where: {
          lifecycleStatus: "ACTIVE",
          onboardingStatus: "APPROVED",
        },
      },
    },
  });

  if (!room || room.ownerId !== ownerId) {
    throw new Error("Room not found or unauthorized");
  }

  if (room.tenants.length > 0) {
    throw new Error(
      `Cannot delete Room ${room.roomNo}. It currently has ${room.tenants.length} active tenant(s). Shift or offboard them first.`
    );
  }

  return prisma.room.delete({
    where: { id: roomId },
  });
}
