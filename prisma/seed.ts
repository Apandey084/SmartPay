import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting deterministic SmartPay demo seed...");

  // 1. Upsert Demo Owner (Atul Pandey)
  const ownerPasswordHash = await bcrypt.hash("Owner@1234", 10);
  const owner = await prisma.user.upsert({
    where: { email: "owner@smartpay.demo" },
    update: {
      name: "Atul Pandey",
      passwordHash: ownerPasswordHash,
      role: "OWNER",
      ownerCode: "SP-ATUL-2026",
      upiId: "atul.estates@okhdfcbank",
      upiDisplayName: "Atul Estates",
      panNumber: "ABCDE1234F",
      propertyAddress: "Atul Estates, 4th Cross, Koramangala 4th Block, Bengaluru, KA 560034",
      isActive: true,
    },
    create: {
      name: "Atul Pandey",
      email: "owner@smartpay.demo",
      phone: "9876500000",
      passwordHash: ownerPasswordHash,
      role: "OWNER",
      ownerCode: "SP-ATUL-2026",
      upiId: "atul.estates@okhdfcbank",
      upiDisplayName: "Atul Estates",
      panNumber: "ABCDE1234F",
      propertyAddress: "Atul Estates, 4th Cross, Koramangala 4th Block, Bengaluru, KA 560034",
      isActive: true,
    },
  });
  console.log(`✓ Owner ready: ${owner.name} (${owner.email}) - Code: ${owner.ownerCode}`);

  // Purge any extraneous/test tenants under Atul Pandey to keep bed counts deterministic
  const demoEmails = [
    "owner@smartpay.demo",
    "rohan@smartpay.demo",
    "priya@smartpay.demo",
    "amit@smartpay.demo",
    "neha@smartpay.demo",
  ];
  const nonDemoTenants = await prisma.tenant.findMany({
    where: {
      ownerId: owner.id,
      email: { notIn: demoEmails },
    },
    select: { id: true, userId: true },
  });
  if (nonDemoTenants.length > 0) {
    const nonDemoIds = nonDemoTenants.map((t) => t.id);
    const nonDemoUserIds = nonDemoTenants.map((t) => t.userId).filter((id): id is string => Boolean(id));
    await prisma.transaction.deleteMany({ where: { tenantId: { in: nonDemoIds } } });
    await prisma.rentCycle.deleteMany({ where: { tenantId: { in: nonDemoIds } } });
    await prisma.tenant.deleteMany({ where: { id: { in: nonDemoIds } } });
    if (nonDemoUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: nonDemoUserIds } } });
    }
    console.log(`✓ Cleaned up ${nonDemoTenants.length} non-demo tenant(s) for clean bed counts`);
  }

  // Also clean up any temporary QA test rooms
  await prisma.room.deleteMany({
    where: {
      ownerId: owner.id,
      roomNo: { notIn: ["Room-101", "Room-102"] },
    },
  });

  // 2. Upsert Rooms under Atul Estates
  const room101 = await prisma.room.upsert({
    where: {
      ownerId_roomNo: {
        ownerId: owner.id,
        roomNo: "Room-101",
      },
    },
    update: {
      capacity: 2,
      floor: "1st Floor",
    },
    create: {
      ownerId: owner.id,
      roomNo: "Room-101",
      capacity: 2,
      floor: "1st Floor",
    },
  });

  const room102 = await prisma.room.upsert({
    where: {
      ownerId_roomNo: {
        ownerId: owner.id,
        roomNo: "Room-102",
      },
    },
    update: {
      capacity: 3,
      floor: "1st Floor",
    },
    create: {
      ownerId: owner.id,
      roomNo: "Room-102",
      capacity: 3,
      floor: "1st Floor",
    },
  });
  console.log(`✓ Rooms seeded: Room-101 (Cap: 2), Room-102 (Cap: 3)`);

  const now = new Date();
  const billingPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const dueDate = new Date(now.getFullYear(), now.getMonth(), 5, 23, 59, 59);

  const tenantPasswordHash = await bcrypt.hash("Tenant@1234", 10);

  // 3. Tenant 1: Rohan Sharma (Room-101, PAID with Receipt)
  const rohanUser = await prisma.user.upsert({
    where: { email: "rohan@smartpay.demo" },
    update: {
      name: "Rohan Sharma",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      phone: "9876543210",
      isActive: true,
    },
    create: {
      name: "Rohan Sharma",
      email: "rohan@smartpay.demo",
      phone: "9876543210",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      isActive: true,
    },
  });

  let rohanTenant = await prisma.tenant.findFirst({
    where: { email: "rohan@smartpay.demo" },
  });
  if (rohanTenant) {
    rohanTenant = await prisma.tenant.update({
      where: { id: rohanTenant.id },
      data: {
        ownerId: owner.id,
        roomId: room101.id,
        userId: rohanUser.id,
        name: "Rohan Sharma",
        phone: "9876543210",
        roomNo: "Room-101",
        rentAmount: 8500,
        dueDateDay: 5,
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  } else {
    rohanTenant = await prisma.tenant.create({
      data: {
        ownerId: owner.id,
        roomId: room101.id,
        userId: rohanUser.id,
        name: "Rohan Sharma",
        email: "rohan@smartpay.demo",
        phone: "9876543210",
        roomNo: "Room-101",
        rentAmount: 8500,
        dueDateDay: 5,
        leaseStart: new Date(2025, 0, 1),
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  }

  const rohanCycle = await prisma.rentCycle.upsert({
    where: {
      tenantId_billingPeriod: {
        tenantId: rohanTenant.id,
        billingPeriod,
      },
    },
    update: {
      amountDue: 8500,
      amountPaid: 8500,
      dueDate,
      paymentStatus: "PAID",
      riskTier: "LOW_RISK",
      delayProbability: 0.04,
    },
    create: {
      tenantId: rohanTenant.id,
      ownerId: owner.id,
      billingPeriod,
      amountDue: 8500,
      amountPaid: 8500,
      dueDate,
      paymentStatus: "PAID",
      riskTier: "LOW_RISK",
      delayProbability: 0.04,
    },
  });

  const rohanTxRef = `TXN-ROHAN-${billingPeriod}-01`;
  const existingRohanTx = await prisma.transaction.findFirst({
    where: { transactionRef: rohanTxRef },
  });
  if (!existingRohanTx) {
    await prisma.transaction.create({
      data: {
        rentCycleId: rohanCycle.id,
        tenantId: rohanTenant.id,
        transactionRef: rohanTxRef,
        utrNumber: "736184920182",
        amount: 8500,
        paymentMethod: "UPI_DIRECT",
        status: "SUCCESS",
        verifiedByOwner: true,
        notes: "Direct UPI payment received via QR",
        paidAt: new Date(Date.now() - 86400000 * 2),
      },
    });
  }
  console.log(`✓ Rohan Sharma seeded: Room-101 | PAID ₹8,500 | LOW_RISK`);

  // 4. Tenant 2: Priya Verma (Room-101, VERIFICATION_PENDING with UTR 849201746392)
  const priyaUser = await prisma.user.upsert({
    where: { email: "priya@smartpay.demo" },
    update: {
      name: "Priya Verma",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      phone: "9876543211",
      isActive: true,
    },
    create: {
      name: "Priya Verma",
      email: "priya@smartpay.demo",
      phone: "9876543211",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      isActive: true,
    },
  });

  let priyaTenant = await prisma.tenant.findFirst({
    where: { email: "priya@smartpay.demo" },
  });
  if (priyaTenant) {
    priyaTenant = await prisma.tenant.update({
      where: { id: priyaTenant.id },
      data: {
        ownerId: owner.id,
        roomId: room101.id,
        userId: priyaUser.id,
        name: "Priya Verma",
        phone: "9876543211",
        roomNo: "Room-101",
        rentAmount: 8500,
        dueDateDay: 5,
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  } else {
    priyaTenant = await prisma.tenant.create({
      data: {
        ownerId: owner.id,
        roomId: room101.id,
        userId: priyaUser.id,
        name: "Priya Verma",
        email: "priya@smartpay.demo",
        phone: "9876543211",
        roomNo: "Room-101",
        rentAmount: 8500,
        dueDateDay: 5,
        leaseStart: new Date(2025, 5, 1),
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  }

  const priyaCycle = await prisma.rentCycle.upsert({
    where: {
      tenantId_billingPeriod: {
        tenantId: priyaTenant.id,
        billingPeriod,
      },
    },
    update: {
      amountDue: 8500,
      amountPaid: 0,
      dueDate,
      paymentStatus: "VERIFICATION_PENDING",
      riskTier: "MEDIUM_RISK",
      delayProbability: 0.38,
    },
    create: {
      tenantId: priyaTenant.id,
      ownerId: owner.id,
      billingPeriod,
      amountDue: 8500,
      amountPaid: 0,
      dueDate,
      paymentStatus: "VERIFICATION_PENDING",
      riskTier: "MEDIUM_RISK",
      delayProbability: 0.38,
    },
  });

  const priyaTxRef = `TXN-849201746392`;
  const existingPriyaTx = await prisma.transaction.findFirst({
    where: { transactionRef: priyaTxRef },
  });
  if (!existingPriyaTx) {
    await prisma.transaction.create({
      data: {
        rentCycleId: priyaCycle.id,
        tenantId: priyaTenant.id,
        transactionRef: priyaTxRef,
        utrNumber: "849201746392",
        amount: 8500,
        paymentMethod: "UPI_DIRECT",
        status: "SUCCESS",
        verifiedByOwner: false,
        notes: "Tenant claimed payment via UTR 849201746392",
        paidAt: new Date(),
      },
    });
  } else {
    await prisma.transaction.update({
      where: { id: existingPriyaTx.id },
      data: {
        verifiedByOwner: false,
        amount: 8500,
        utrNumber: "849201746392",
        paidAt: new Date(),
      },
    });
  }
  console.log(`✓ Priya Verma seeded: Room-101 | VERIFICATION_PENDING (UTR 849201746392 ready for 1-click verify)`);

  // 5. Tenant 3: Amitabh Das (Room-102, PENDING ₹9,000, HIGH_RISK)
  const amitUser = await prisma.user.upsert({
    where: { email: "amit@smartpay.demo" },
    update: {
      name: "Amitabh Das",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      phone: "9876543212",
      isActive: true,
    },
    create: {
      name: "Amitabh Das",
      email: "amit@smartpay.demo",
      phone: "9876543212",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      isActive: true,
    },
  });

  let amitTenant = await prisma.tenant.findFirst({
    where: { email: "amit@smartpay.demo" },
  });
  if (amitTenant) {
    amitTenant = await prisma.tenant.update({
      where: { id: amitTenant.id },
      data: {
        ownerId: owner.id,
        roomId: room102.id,
        userId: amitUser.id,
        name: "Amitabh Das",
        phone: "9876543212",
        roomNo: "Room-102",
        rentAmount: 9000,
        dueDateDay: 5,
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  } else {
    amitTenant = await prisma.tenant.create({
      data: {
        ownerId: owner.id,
        roomId: room102.id,
        userId: amitUser.id,
        name: "Amitabh Das",
        email: "amit@smartpay.demo",
        phone: "9876543212",
        roomNo: "Room-102",
        rentAmount: 9000,
        dueDateDay: 5,
        leaseStart: new Date(2026, 1, 1),
        status: "ACTIVE",
        onboardingStatus: "APPROVED",
        lifecycleStatus: "ACTIVE",
      },
    });
  }

  const amitCycle = await prisma.rentCycle.upsert({
    where: {
      tenantId_billingPeriod: {
        tenantId: amitTenant.id,
        billingPeriod,
      },
    },
    update: {
      amountDue: 9000,
      amountPaid: 0,
      balanceDue: 9000,
      dueDate,
      paymentStatus: "PENDING",
      riskTier: "HIGH_RISK",
      delayProbability: 0.82,
    },
    create: {
      tenantId: amitTenant.id,
      ownerId: owner.id,
      billingPeriod,
      amountDue: 9000,
      amountPaid: 0,
      balanceDue: 9000,
      dueDate,
      paymentStatus: "PENDING",
      riskTier: "HIGH_RISK",
      delayProbability: 0.82,
    },
  });
  console.log(`✓ Amitabh Das seeded: Room-102 | PENDING ₹9,000 | HIGH_RISK (Ready for UPI QR / Cash Demo)`);

  // 6. Tenant 4: Neha Gupta (Room-102, PENDING_APPROVAL)
  const nehaUser = await prisma.user.upsert({
    where: { email: "neha@smartpay.demo" },
    update: {
      name: "Neha Gupta",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      phone: "9876543213",
      isActive: true,
    },
    create: {
      name: "Neha Gupta",
      email: "neha@smartpay.demo",
      phone: "9876543213",
      passwordHash: tenantPasswordHash,
      role: "TENANT",
      isActive: true,
    },
  });

  let nehaTenant = await prisma.tenant.findFirst({
    where: { email: "neha@smartpay.demo" },
  });
  if (nehaTenant) {
    nehaTenant = await prisma.tenant.update({
      where: { id: nehaTenant.id },
      data: {
        ownerId: owner.id,
        roomId: room102.id,
        userId: nehaUser.id,
        name: "Neha Gupta",
        phone: "9876543213",
        roomNo: "Room-102",
        rentAmount: 9000,
        dueDateDay: 5,
        status: "ACTIVE",
        onboardingStatus: "PENDING_APPROVAL",
        lifecycleStatus: "ACTIVE",
      },
    });
  } else {
    nehaTenant = await prisma.tenant.create({
      data: {
        ownerId: owner.id,
        roomId: room102.id,
        userId: nehaUser.id,
        name: "Neha Gupta",
        email: "neha@smartpay.demo",
        phone: "9876543213",
        roomNo: "Room-102",
        rentAmount: 9000,
        dueDateDay: 5,
        leaseStart: new Date(),
        status: "ACTIVE",
        onboardingStatus: "PENDING_APPROVAL",
        lifecycleStatus: "ACTIVE",
      },
    });
  }
  console.log(`✓ Neha Gupta seeded: Room-102 | PENDING_APPROVAL (Ready for Owner Onboarding Approval Demo)`);

  // 7. Seed Initial Multi-Channel Notification Audit Logs
  await prisma.notificationLog.deleteMany({
    where: {
      rentCycleId: { in: [rohanCycle.id, priyaCycle.id, amitCycle.id] },
    },
  });

  await prisma.notificationLog.createMany({
    data: [
      {
        rentCycleId: rohanCycle.id,
        tenantId: rohanTenant.id,
        channel: "EMAIL",
        stage: "RECEIPT",
        status: "SENT",
        recipient: "rohan@smartpay.demo",
        message: "SmartPay Rent Receipt: ₹8,500 settled for Room-101. HRA Tax Receipt attached.",
        sentAt: new Date(Date.now() - 86400000 * 2),
      },
      {
        rentCycleId: priyaCycle.id,
        tenantId: priyaTenant.id,
        channel: "WHATSAPP",
        stage: "T_MINUS_3",
        status: "SENT",
        recipient: "9876543211",
        message: "Hello Priya, your rent of ₹8,500 for Room-101 is due in 3 days. Pay via 1-tap UPI.",
        sentAt: new Date(Date.now() - 86400000 * 3),
      },
      {
        rentCycleId: amitCycle.id,
        tenantId: amitTenant.id,
        channel: "WHATSAPP",
        stage: "T_ZERO",
        status: "SENT",
        recipient: "9876543212",
        message: "Hello Amitabh, today is the due date for your rent of ₹9,000 for Room-102. Pay via UPI.",
        sentAt: new Date(Date.now() - 3600000 * 4),
      },
      {
        rentCycleId: amitCycle.id,
        tenantId: amitTenant.id,
        channel: "EMAIL",
        stage: "T_ZERO",
        status: "SENT",
        recipient: "amit@smartpay.demo",
        message: "Rent Due Today: ₹9,000 for Room-102. Zero-commission payment link attached.",
        sentAt: new Date(Date.now() - 3600000 * 4),
      },
    ],
  });
  console.log(`✓ Notification audit logs seeded for multi-channel escalation timeline.`);

  console.log(`\n🎉 Seed completed successfully!`);
  console.log(`----------------------------------------------------------------`);
  console.log(`Owner:  owner@smartpay.demo / Owner@1234  [Code: SP-ATUL-2026]`);
  console.log(`Tenant: amit@smartpay.demo  / Tenant@1234 [Pending ₹9,000 High Risk]`);
  console.log(`Tenant: priya@smartpay.demo / Tenant@1234 [UTR 849201746392 Pending Verify]`);
  console.log(`Tenant: rohan@smartpay.demo / Tenant@1234 [Paid with Receipt]`);
  console.log(`Tenant: neha@smartpay.demo  / Tenant@1234 [Pending Owner Approval]`);
  console.log(`----------------------------------------------------------------`);
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
