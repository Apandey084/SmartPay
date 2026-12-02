import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function generateOwnerCode(name: string): string {
  const clean = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const prefix = (clean.padEnd(4, "X")).slice(0, 4);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `SP-${prefix}-${random}`;
}

async function main() {
  console.log("=== Starting SmartPay Room & Owner Code Migration ===");

  // 1. Backfill Owner codes
  const owners = await prisma.user.findMany({
    where: { role: "OWNER" },
  });

  console.log(`Found ${owners.length} owners.`);
  for (const owner of owners) {
    let code = (owner as any).ownerCode;
    if (!code) {
      let unique = false;
      while (!unique) {
        code = generateOwnerCode(owner.name || "PROP");
        const existing = await prisma.user.findFirst({
          where: { ownerCode: code },
        });
        if (!existing) unique = true;
      }
      await prisma.user.update({
        where: { id: owner.id },
        data: {
          ownerCode: code,
          isActive: true,
        },
      });
      console.log(`Assigned ownerCode: ${code} to owner: ${owner.name} (${owner.id})`);
    } else {
      console.log(`Owner ${owner.name} already has ownerCode: ${code}`);
    }
  }

  // 2. Migrate existing roomNo in Tenants into Room records
  const tenants = await prisma.tenant.findMany();
  console.log(`Found ${tenants.length} tenants to inspect for Room migration.`);

  for (const tenant of tenants) {
    if (!tenant.roomId && tenant.roomNo && tenant.ownerId) {
      // Find or create room
      let room = await prisma.room.findUnique({
        where: {
          ownerId_roomNo: {
            ownerId: tenant.ownerId,
            roomNo: tenant.roomNo,
          },
        },
      });

      if (!room) {
        room = await prisma.room.create({
          data: {
            ownerId: tenant.ownerId,
            roomNo: tenant.roomNo,
            capacity: 2, // Default 2 beds for multi-roommate support
            floor: "1st Floor",
          },
        });
        console.log(`Created Room ${room.roomNo} for owner ${tenant.ownerId}`);
      }

      await prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          roomId: room.id,
          onboardingStatus: (tenant as any).onboardingStatus || "APPROVED",
          lifecycleStatus: (tenant as any).lifecycleStatus || "ACTIVE",
        },
      });
      console.log(`Linked tenant ${tenant.name} (${tenant.id}) to Room ${room.roomNo} (${room.id})`);
    }
  }

  // 3. Ensure sparse unique index on User.ownerCode in MongoDB
  try {
    const rawIndexes = await prisma.$runCommandRaw({
      listIndexes: "User",
    }) as any;

    const indexes = rawIndexes?.cursor?.firstBatch || [];
    const ownerCodeIdx = indexes.find((idx: any) => idx.name === "User_ownerCode_key");
    if (ownerCodeIdx && !ownerCodeIdx.sparse) {
      console.log("Dropping non-sparse User_ownerCode_key index in MongoDB Atlas...");
      await prisma.$runCommandRaw({
        dropIndexes: "User",
        index: "User_ownerCode_key",
      });
      console.log("Dropped non-sparse index.");
    }

    // Recreate as sparse unique index
    console.log("Creating sparse unique index on User.ownerCode...");
    await prisma.$runCommandRaw({
      createIndexes: "User",
      indexes: [
        {
          key: { ownerCode: 1 },
          name: "User_ownerCode_key",
          unique: true,
          sparse: true,
        },
      ],
    });
    console.log("Sparse unique index on User.ownerCode verified successfully!");
  } catch (err: any) {
    console.warn("Notice during index setup:", err.message);
  }

  console.log("=== Migration & Backfill Completed Successfully ===");
}

main()
  .catch((e) => {
    console.error("Migration failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
