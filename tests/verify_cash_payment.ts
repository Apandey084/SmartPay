/**
 * verify_cash_payment.ts
 * Automated verification suite for the Manual Cash Payment Recording feature.
 * Run with: npm run verify:cash
 */

import { PrismaClient, PaymentStatus, PaymentMethod, Role } from "@prisma/client";
import * as crypto from "crypto";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const prisma = new PrismaClient();

// ─── Helpers ─────────────────────────────────────────────────────────────────

function log(label: string, pass: boolean, detail?: string) {
  const icon = pass ? "✅" : "❌";
  console.log(`${icon} ${label}${detail ? ` → ${detail}` : ""}`);
  return pass;
}

async function getOwnerToken(): Promise<string | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/auth/token`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.token || null;
  } catch {
    return null;
  }
}

async function getTenantToken(): Promise<string | null> {
  try {
    // Find first TENANT user and get token via login
    const tenant = await prisma.user.findFirst({ where: { role: "TENANT" } });
    if (!tenant) return null;
    // Use a known test password or the token endpoint with tenant override
    const res = await fetch(`${BASE_URL}/api/auth/token?role=TENANT`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.token || null;
  } catch {
    return null;
  }
}

async function createTestRentCycle(
  ownerId: string,
  tenantId: string,
  amountDue = 10000,
  amountPaid = 0,
  status: PaymentStatus = PaymentStatus.PENDING,
  billingPeriod = `TEST-${Date.now()}`
): Promise<{ id: string; billingPeriod: string; amountDue: number; amountPaid: number }> {
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 5);
  return prisma.rentCycle.create({
    data: {
      tenantId,
      ownerId,
      billingPeriod,
      amountDue,
      amountPaid,
      dueDate,
      paymentStatus: status,
    },
  });
}

async function cleanup(rentCycleIds: string[]) {
  if (rentCycleIds.length === 0) return;
  // Delete related transactions first
  await prisma.transaction.deleteMany({
    where: { rentCycleId: { in: rentCycleIds } },
  });
  await prisma.rentCycle.deleteMany({
    where: { id: { in: rentCycleIds } },
  });
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("   SmartPay: Cash Payment Recording — Verification");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  let passed = 0;
  let failed = 0;
  const rentCycleIds: string[] = [];

  // ── Pre-flight: Resolve test actors ─────────────────────────────────────────
  const owner = await prisma.user.findFirst({ where: { role: "OWNER" } });
  const tenant = await prisma.tenant.findFirst({ where: { ownerId: owner?.id } });

  if (!owner || !tenant) {
    console.log("❌ SKIP: No Owner/Tenant found in DB. Seed data first.\n");
    await prisma.$disconnect();
    process.exit(1);
  }

  const ownerToken = await getOwnerToken();
  if (!ownerToken) {
    console.log("❌ SKIP: Could not obtain Owner JWT. Ensure Next.js dev server is running on port 3000.\n");
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log(`📋 Owner: ${owner.name} (${owner.id})`);
  console.log(`📋 Tenant: ${tenant.name} — Room ${tenant.roomNo}\n`);

  // ── Test 1: No auth header → 401 ──────────────────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 1000 }),
    });
    const ok = res.status === 401;
    if (log("Test 1: No auth header → 401 Unauthorized", ok, `HTTP ${res.status}`)) passed++; else failed++;
  }

  // ── Test 2: TENANT token → 403 ────────────────────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id);
    rentCycleIds.push(cycle.id);

    const tenantToken = await getTenantToken();
    if (!tenantToken) {
      log("Test 2: TENANT role → 403 Forbidden", false, "SKIP — could not get tenant token");
      failed++;
    } else {
      const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${tenantToken}` },
        body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 1000 }),
      });
      const ok = res.status === 403;
      if (log("Test 2: TENANT role → 403 Forbidden", ok, `HTTP ${res.status}`)) passed++; else failed++;
    }
  }

  // ── Test 3: Different owner's cycle → 403 ─────────────────────────────────
  {
    // Create a second owner
    const otherOwner = await prisma.user.findFirst({
      where: { role: "OWNER", id: { not: owner.id } },
    });
    if (!otherOwner) {
      log("Test 3: Cross-owner access → 403", false, "SKIP — only 1 owner in DB");
      failed++;
    } else {
      const otherTenant = await prisma.tenant.findFirst({ where: { ownerId: otherOwner.id } });
      if (!otherTenant) {
        log("Test 3: Cross-owner access → 403", false, "SKIP — other owner has no tenants");
        failed++;
      } else {
        const cycle = await createTestRentCycle(otherOwner.id, otherTenant.id);
        rentCycleIds.push(cycle.id);

        const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 1000 }),
        });
        const ok = res.status === 403;
        if (log("Test 3: Cross-owner access → 403 Forbidden", ok, `HTTP ${res.status}`)) passed++; else failed++;
      }
    }
  }

  // ── Test 4: Overpayment → 400 ─────────────────────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id, 8000, 0);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 10000 }),
    });
    const ok = res.status === 400;
    if (log("Test 4: Overpayment guard → 400 Bad Request", ok, `HTTP ${res.status}`)) passed++; else failed++;
  }

  // ── Test 5: Partial cash payment → PARTIAL status ─────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id, 10000, 0);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 4000, notes: "Partial cash test" }),
    });
    const data = await res.json();
    const ok =
      res.status === 200 &&
      data.rentCycle?.paymentStatus === "PARTIAL" &&
      data.transaction?.paymentMethod === "CASH" &&
      data.transaction?.amount === 4000 &&
      data.transaction?.verifiedByOwner === true;
    if (log("Test 5: Partial cash → PARTIAL status", ok, `Status: ${data.rentCycle?.paymentStatus}, Paid: ${data.transaction?.amount}`)) passed++; else failed++;
  }

  // ── Test 6: Full cash payment → PAID status ───────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id, 6000, 0);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 6000, notes: "Full cash handover at door" }),
    });
    const data = await res.json();
    const ok =
      res.status === 200 &&
      data.rentCycle?.paymentStatus === "PAID" &&
      data.transaction?.paymentMethod === "CASH" &&
      data.transaction?.amount === 6000 &&
      data.transaction?.verifiedByOwner === true;
    if (log("Test 6: Full cash → PAID status + receipt dispatched", ok, `Status: ${data.rentCycle?.paymentStatus}, Amount: ₹${data.transaction?.amount}`)) passed++; else failed++;

    // Also verify receipt info is present
    const receiptOk = Boolean(data.receipt);
    if (log("Test 6b: Receipt metadata returned", receiptOk, data.receipt ? "receipt object present" : "MISSING")) {
      passed++;
    } else {
      failed++;
    }
  }

  // ── Test 7: Cash on already-PAID cycle → 400 ─────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id, 5000, 5000, PaymentStatus.PAID);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 1000 }),
    });
    const ok = res.status === 400;
    if (log("Test 7: Cash on PAID cycle → 400 Bad Request", ok, `HTTP ${res.status}`)) passed++; else failed++;
  }

  // ── Test 8: Zero amount → 400 ────────────────────────────────────────────
  {
    const cycle = await createTestRentCycle(owner.id, tenant.id, 7000, 0);
    rentCycleIds.push(cycle.id);

    const res = await fetch(`${BASE_URL}/api/payments/record-cash`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ rentCycleId: cycle.id, amountPaid: 0 }),
    });
    const ok = res.status === 400;
    if (log("Test 8: Zero amount → 400 Bad Request", ok, `HTTP ${res.status}`)) passed++; else failed++;
  }

  // ── Test 9: Prisma DB — verify CASH transaction fields ────────────────────
  {
    const cashTx = await prisma.transaction.findFirst({
      where: { paymentMethod: PaymentMethod.CASH, verifiedByOwner: true },
      orderBy: { paidAt: "desc" },
    });
    const ok =
      cashTx !== null &&
      cashTx.paymentMethod === "CASH" &&
      cashTx.verifiedByOwner === true &&
      (cashTx.transactionRef?.startsWith("CASH-") ?? false);
    if (log(
      "Test 9: DB — CASH Transaction fields correct",
      ok,
      cashTx ? `ref: ${cashTx.transactionRef}, method: ${cashTx.paymentMethod}` : "No CASH transaction found"
    )) passed++; else failed++;
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────
  console.log(`\n🧹 Cleaning up ${rentCycleIds.length} test rent cycles...`);
  await cleanup(rentCycleIds);

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`📊 Results: ${passed} PASSED / ${failed} FAILED / ${passed + failed} TOTAL`);
  if (failed === 0) {
    console.log("🎉 All cash payment tests PASSED!\n");
  } else {
    console.log("⚠️  Some tests failed. Review errors above.\n");
  }
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error("Fatal error:", err);
  await prisma.$disconnect();
  process.exit(1);
});
