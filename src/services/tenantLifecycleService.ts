import prisma from "@/lib/prisma";
import { checkRoomCapacityAvailable } from "./roomService";

export interface UpdateTenantInput {
  name?: string;
  phone?: string;
  email?: string;
  rentAmount?: number;
  dueDateDay?: number;
  roomId?: string;
  roomNo?: string;
}

/**
 * Update tenant details or shift tenant to another room.
 * Enforces room capacity checks on room shift.
 */
export async function updateTenant(ownerId: string, tenantId: string, data: UpdateTenantInput) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { room: true },
  });

  if (!tenant || tenant.ownerId !== ownerId) {
    throw new Error("Tenant not found or unauthorized");
  }

  let newRoomId = tenant.roomId;
  let newRoomNo = tenant.roomNo;

  // Handle room shift if roomId or roomNo provided
  if (data.roomId && data.roomId !== tenant.roomId) {
    const capacityCheck = await checkRoomCapacityAvailable(data.roomId, tenantId);
    if (!capacityCheck.available) {
      throw new Error(capacityCheck.reason || "Target room has reached maximum bed capacity");
    }
    newRoomId = data.roomId;
    newRoomNo = capacityCheck.room.roomNo;
  } else if (data.roomNo && data.roomNo.trim() !== tenant.roomNo) {
    // Lookup room by roomNo
    const targetRoom = await prisma.room.findUnique({
      where: {
        ownerId_roomNo: {
          ownerId,
          roomNo: data.roomNo.trim(),
        },
      },
    });

    if (targetRoom) {
      const capacityCheck = await checkRoomCapacityAvailable(targetRoom.id, tenantId);
      if (!capacityCheck.available) {
        throw new Error(capacityCheck.reason || "Target room has reached maximum bed capacity");
      }
      newRoomId = targetRoom.id;
      newRoomNo = targetRoom.roomNo;
    } else {
      // Create new room if doesn't exist
      const created = await prisma.room.create({
        data: {
          ownerId,
          roomNo: data.roomNo.trim(),
          capacity: 2,
          floor: "1st Floor",
        },
      });
      newRoomId = created.id;
      newRoomNo = created.roomNo;
    }
  }

  const updated = await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      ...(data.name ? { name: data.name.trim() } : {}),
      ...(data.phone ? { phone: data.phone.trim() } : {}),
      ...(data.email !== undefined ? { email: data.email ? data.email.trim().toLowerCase() : null } : {}),
      ...(data.rentAmount ? { rentAmount: Number(data.rentAmount) } : {}),
      ...(data.dueDateDay ? { dueDateDay: Number(data.dueDateDay) } : {}),
      roomId: newRoomId,
      roomNo: newRoomNo,
    },
    include: {
      room: true,
    },
  });

  return updated;
}

/**
 * Soft Offboard (Deboard) a Tenant:
 * - Sets lifecycleStatus = "OFFBOARDED", status = "INACTIVE", offboardedAt = new Date()
 * - Disables linked User account (isActive = false)
 * - Frees up their bed in Room occupancy immediately
 * - Preserves all historical RentCycles and Transactions intact for accounting audits
 */
export async function softOffboardTenant(ownerId: string, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
  });

  if (!tenant || tenant.ownerId !== ownerId) {
    throw new Error("Tenant not found or unauthorized");
  }

  if (tenant.lifecycleStatus === "OFFBOARDED") {
    throw new Error("Tenant has already been offboarded");
  }

  const offboardedAt = new Date();

  // 1. Update tenant status
  const updatedTenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      lifecycleStatus: "OFFBOARDED",
      status: "INACTIVE",
      offboardedAt,
    },
  });

  // 2. Disable login for linked user
  if (tenant.userId) {
    await prisma.user.update({
      where: { id: tenant.userId },
      data: { isActive: false },
    }).catch(() => {});
  } else if (tenant.email) {
    await prisma.user.updateMany({
      where: { email: tenant.email.toLowerCase(), role: "TENANT" },
      data: { isActive: false },
    }).catch(() => {});
  }

  return {
    success: true,
    message: `Tenant ${tenant.name} offboarded successfully. Bed in Room ${tenant.roomNo} is now vacant.`,
    tenant: updatedTenant,
  };
}

/**
 * Permanent Hard Cascade Deletion:
 * - Safeguards paid financial records unless force=true
 * - Removes unlinked/test records, pending cycles, transactions, and tenant
 */
export async function hardDeleteTenant(ownerId: string, tenantId: string, force = false) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      transactions: true,
      rentCycles: true,
    },
  });

  if (!tenant || tenant.ownerId !== ownerId) {
    throw new Error("Tenant not found or unauthorized");
  }

  const hasPaidRecords =
    tenant.transactions.some((t) => t.status === "SUCCESS") ||
    tenant.rentCycles.some((r) => r.amountPaid > 0);

  if (hasPaidRecords && !force) {
    throw new Error(
      "Cannot delete tenant with paid financial records. Use Soft Offboard to retain accounting audit trails, or pass force=true."
    );
  }

  // Delete transactions, rent cycles, then tenant
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { tenantId } }),
    prisma.rentCycle.deleteMany({ where: { tenantId } }),
    prisma.tenant.delete({ where: { id: tenantId } }),
  ]);

  // Clean up linked user account if it has no other tenants
  if (tenant.userId) {
    const remainingTenants = await prisma.tenant.count({
      where: { userId: tenant.userId },
    });
    if (remainingTenants === 0) {
      await prisma.user.delete({ where: { id: tenant.userId } }).catch(() => {});
    }
  }

  return {
    success: true,
    message: `Tenant ${tenant.name} and related records permanently deleted.`,
  };
}
