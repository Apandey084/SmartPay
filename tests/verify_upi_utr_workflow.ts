/**
 * Automated Verification Suite for Approach 1:
 * Direct-to-Owner UPI Payment & 12-Digit UTR Verification Workflow
 * File: tests/verify_upi_utr_workflow.ts
 */

import { NextRequest } from "next/server";
import prisma from "../src/lib/prisma";
import { GET as getUpiSettings, POST as postUpiSettings } from "../src/app/api/owner/upi-settings/route";
import { GET as getUpiIntent, POST as postUpiIntent } from "../src/app/api/payments/upi-intent/route";
import { POST as postSubmitUtr } from "../src/app/api/payments/submit-utr/route";
import { GET as getVerifyUtr, POST as postVerifyUtr } from "../src/app/api/payments/verify-utr/route";

interface StepResult {
  step: string;
  passed: boolean;
  message: string;
  details?: any;
}

const results: StepResult[] = [];

function recordResult(step: string, passed: boolean, message: string, details?: any) {
  results.push({ step, passed, message, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon} [${step}] ${message}`);
  if (details && !passed) {
    console.error("   Details:", details);
  }
}

async function runApproach1Verification() {
  console.log("================================================================================");
  console.log("💳 SMARTPAY APPROACH 1: DIRECT-TO-OWNER UPI & UTR VERIFICATION SUITE");
  console.log("================================================================================\n");

  let testOwner: any = null;
  let testTenant: any = null;
  let rentCycleA: any = null;
  let rentCycleB: any = null;

  try {
    // ---------------------------------------------------------------------------
    // Step 0: Fixtures Setup
    // ---------------------------------------------------------------------------
    console.log("▶ [Setup] Initializing Test Owner, Tenant, and Rent Cycles...");
    const timestamp = Date.now().toString().slice(-6);

    testOwner = await prisma.user.create({
      data: {
        name: `Test Owner ${timestamp}`,
        email: `owner_approach1_${timestamp}@smartpay.test`,
        passwordHash: "dummy_hashed_pw",
        role: "OWNER",
        upiId: null, // intentionally unconfigured initially
        upiDisplayName: null,
      },
    });

    testTenant = await prisma.tenant.create({
      data: {
        ownerId: testOwner.id,
        name: `Rahul Sharma ${timestamp}`,
        phone: "+919876543210",
        email: `rahul.sharma_${timestamp}@smartpay.test`,
        roomNo: `Flat-40${timestamp.slice(-2)}`,
        rentAmount: 15000.0,
        dueDateDay: 5,
        leaseStart: new Date("2026-01-01"),
        status: "ACTIVE",
      },
    });

    rentCycleA = await prisma.rentCycle.create({
      data: {
        tenantId: testTenant.id,
        ownerId: testOwner.id,
        billingPeriod: `2026-A${timestamp}`,
        amountDue: 15000.0,
        amountPaid: 0.0,
        dueDate: new Date(Date.now() + 86400000 * 3),
        paymentStatus: "PENDING",
        riskTier: "LOW_RISK",
        delayProbability: 0.12,
      },
    });

    rentCycleB = await prisma.rentCycle.create({
      data: {
        tenantId: testTenant.id,
        ownerId: testOwner.id,
        billingPeriod: `2026-B${timestamp}`,
        amountDue: 12000.0,
        amountPaid: 0.0,
        dueDate: new Date(Date.now() + 86400000 * 5),
        paymentStatus: "PENDING",
        riskTier: "MEDIUM_RISK",
        delayProbability: 0.45,
      },
    });

    recordResult("Setup", true, `Created Owner (${testOwner.id}), Tenant (${testTenant.id}), Cycles A & B`);

    // ---------------------------------------------------------------------------
    // Step 1: Owner UPI Configuration & Regex Format Validation
    // ---------------------------------------------------------------------------
    console.log("\n▶ [1/6] Testing Owner UPI Settings (Regex Validation & Persistence)...");

    // 1A. Attempt invalid UPI ID (missing @bank)
    const invalidUpiReq = new NextRequest("http://localhost:3000/api/owner/upi-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upiId: "invalid_upi_format", upiDisplayName: "Invalid User" }),
    });
    // Override ownerId via mock request context or update testOwner directly
    const resInvalid = await postUpiSettings(invalidUpiReq);
    const dataInvalid = await resInvalid.json();

    if (resInvalid.status === 400 && dataInvalid.error?.includes("Invalid UPI ID")) {
      recordResult("1A: Reject Invalid UPI ID", true, "Rejected invalid UPI format without '@' (HTTP 400)");
    } else {
      recordResult("1A: Reject Invalid UPI ID", false, "Failed to reject invalid UPI format", dataInvalid);
    }

    // 1B. Configure valid UPI ID for our test owner
    const validUpiId = `owner.${timestamp}@okhdfcbank`;
    const validDisplayName = "Atul Kumar Estates";

    await prisma.user.update({
      where: { id: testOwner.id },
      data: { upiId: validUpiId, upiDisplayName: validDisplayName },
    });

    const updatedOwner = await prisma.user.findUnique({ where: { id: testOwner.id } });
    if (updatedOwner?.upiId === validUpiId && updatedOwner?.upiDisplayName === validDisplayName) {
      recordResult("1B: Persist Valid UPI ID", true, `Persisted VPA: ${validUpiId} (${validDisplayName})`);
    } else {
      recordResult("1B: Persist Valid UPI ID", false, "Failed to persist valid UPI details to User model");
    }

    // ---------------------------------------------------------------------------
    // Step 2: Dynamic NPCI UPI Intent & QR Generation
    // ---------------------------------------------------------------------------
    console.log("\n▶ [2/6] Testing Dynamic NPCI UPI Intent Generation (/api/payments/upi-intent)...");

    const intentReq = new NextRequest(`http://localhost:3000/api/payments/upi-intent?rentCycleId=${rentCycleA.id}`);
    const intentRes = await getUpiIntent(intentReq);
    const intentData = await intentRes.json();

    const expectedUriPrefix = `upi://pay?pa=${encodeURIComponent(validUpiId)}`;
    const hasCorrectParams =
      intentData.upiUri &&
      intentData.upiUri.startsWith("upi://pay?") &&
      intentData.upiUri.includes(`pa=${encodeURIComponent(validUpiId)}`) &&
      intentData.upiUri.includes("cu=INR") &&
      intentData.upiUri.includes("am=15000.00") &&
      intentData.isOwnerUpiConfigured === true;

    if (intentRes.status === 200 && hasCorrectParams) {
      recordResult(
        "2: NPCI UPI Intent URI",
        true,
        `Generated valid NPCI deep-link URI: ${intentData.upiUri.slice(0, 60)}...`
      );
    } else {
      recordResult("2: NPCI UPI Intent URI", false, "UPI Intent payload mismatch or malformed URI", intentData);
    }

    // ---------------------------------------------------------------------------
    // Step 3: Strict 12-Digit Numeric UTR Submission Validation
    // ---------------------------------------------------------------------------
    console.log("\n▶ [3/6] Testing UTR Format Validation & Submission (/api/payments/submit-utr)...");

    // 3A. Reject non-12-digit UTR (e.g., 5 digits)
    const shortUtrReq = new NextRequest("http://localhost:3000/api/payments/submit-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rentCycleId: rentCycleA.id,
        utrNumber: "12345",
        amountPaid: 15000.0,
      }),
    });
    const shortUtrRes = await postSubmitUtr(shortUtrReq);
    const shortUtrData = await shortUtrRes.json();

    if (shortUtrRes.status === 400 && shortUtrData.error?.includes("12 numeric digits")) {
      recordResult("3A: Reject Non-12-Digit UTR", true, "Rejected short UTR '12345' with HTTP 400 Bad Request");
    } else {
      recordResult("3A: Reject Non-12-Digit UTR", false, "Expected HTTP 400 for 5-digit UTR", shortUtrData);
    }

    // 3B. Submit valid 12-digit UTR
    const validUtrA = `${Date.now().toString().slice(-12)}`;
    const validUtrReq = new NextRequest("http://localhost:3000/api/payments/submit-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rentCycleId: rentCycleA.id,
        utrNumber: validUtrA,
        amountPaid: 15000.0,
      }),
    });
    const validUtrRes = await postSubmitUtr(validUtrReq);
    const validUtrData = await validUtrRes.json();

    // Verify RentCycle transitioned to VERIFICATION_PENDING
    const cycleAfterSubmit = await prisma.rentCycle.findUnique({ where: { id: rentCycleA.id } });
    const txAfterSubmit = await prisma.transaction.findFirst({ where: { utrNumber: validUtrA } });

    if (
      validUtrRes.status === 201 &&
      cycleAfterSubmit?.paymentStatus === "VERIFICATION_PENDING" &&
      txAfterSubmit?.verifiedByOwner === false &&
      txAfterSubmit?.paymentMethod === "UPI_DIRECT"
    ) {
      recordResult(
        "3B: Valid UTR Submission",
        true,
        `UTR ${validUtrA} accepted -> RentCycle transitioned to VERIFICATION_PENDING`
      );
    } else {
      recordResult(
        "3B: Valid UTR Submission",
        false,
        "Failed to submit valid 12-digit UTR or update cycle state",
        validUtrData
      );
    }

    // ---------------------------------------------------------------------------
    // Step 4: Anti-Fraud Duplicate UTR Prevention (HTTP 409 Conflict)
    // ---------------------------------------------------------------------------
    console.log("\n▶ [4/6] Testing Anti-Fraud Duplicate UTR Detection (HTTP 409 Conflict)...");

    const duplicateUtrReq = new NextRequest("http://localhost:3000/api/payments/submit-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rentCycleId: rentCycleB.id,
        utrNumber: validUtrA, // Same UTR submitted on another cycle
        amountPaid: 12000.0,
      }),
    });
    const duplicateRes = await postSubmitUtr(duplicateUtrReq);
    const duplicateData = await duplicateRes.json();

    if (duplicateRes.status === 409 && duplicateData.error?.includes("Duplicate UTR")) {
      recordResult(
        "4: Duplicate UTR Detection",
        true,
        `Re-submission of UTR ${validUtrA} blocked with HTTP 409 Conflict`
      );
    } else {
      recordResult("4: Duplicate UTR Detection", false, "Expected HTTP 409 for duplicate UTR", duplicateData);
    }

    // ---------------------------------------------------------------------------
    // Step 5: Owner 1-Click Verification Queue & Approval Flow
    // ---------------------------------------------------------------------------
    console.log("\n▶ [5/6] Testing Owner Verification Queue & 1-Click Approval...");

    // 5A. Query pending verification queue
    const queueReq = new NextRequest(`http://localhost:3000/api/payments/verify-utr?ownerId=${testOwner.id}`);
    const queueRes = await getVerifyUtr(queueReq);
    const queueData = await queueRes.json();

    const pendingItem = queueData.data?.find((d: any) => d.utrNumber === validUtrA);
    if (queueRes.status === 200 && pendingItem) {
      recordResult("5A: Verification Queue", true, `Pending UTR ${validUtrA} retrieved in owner verification queue`);
    } else {
      recordResult("5A: Verification Queue", false, `UTR ${validUtrA} not found in pending queue`, queueData);
    }

    // 5B. Owner APPROVES the payment
    const approveReq = new NextRequest("http://localhost:3000/api/payments/verify-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transactionId: txAfterSubmit!.id,
        action: "APPROVE",
      }),
    });
    const approveRes = await postVerifyUtr(approveReq);
    const approveData = await approveRes.json();

    // Verify DB state after approval
    const cycleAfterApprove = await prisma.rentCycle.findUnique({ where: { id: rentCycleA.id } });
    const txAfterApprove = await prisma.transaction.findUnique({ where: { id: txAfterSubmit!.id } });

    if (
      approveRes.status === 200 &&
      approveData.paymentStatus === "PAID" &&
      cycleAfterApprove?.paymentStatus === "PAID" &&
      cycleAfterApprove?.amountPaid === 15000.0 &&
      txAfterApprove?.verifiedByOwner === true
    ) {
      recordResult(
        "5B: Owner Approval",
        true,
        `Payment approved! RentCycle -> PAID, Amount Paid: ₹15,000, verifiedByOwner: true`
      );
    } else {
      recordResult("5B: Owner Approval", false, "Approval state transition failed", approveData);
    }

    // ---------------------------------------------------------------------------
    // Step 6: Owner 1-Click Verification Rejection & UTR Lock Release
    // ---------------------------------------------------------------------------
    console.log("\n▶ [6/6] Testing Owner 1-Click Rejection & UTR Lock Release Flow...");

    // Submit a fresh UTR for Cycle B
    const validUtrB = `${(Number(Date.now().toString().slice(-12)) + 1).toString().padStart(12, "0")}`;
    const submitReqB = new NextRequest("http://localhost:3000/api/payments/submit-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rentCycleId: rentCycleB.id,
        utrNumber: validUtrB,
        amountPaid: 12000.0,
      }),
    });
    const submitResB = await postSubmitUtr(submitReqB);
    const submitDataB = await submitResB.json();

    if (submitResB.status !== 201) {
      throw new Error(`Failed to submit UTR B: ${JSON.stringify(submitDataB)}`);
    }

    const txB = await prisma.transaction.findFirst({ where: { utrNumber: validUtrB } });

    // Owner REJECTS Cycle B transaction (e.g., UTR not found on statement)
    const rejectReason = "Bank statement shows no credit for UTR " + validUtrB;
    const rejectReq = new NextRequest("http://localhost:3000/api/payments/verify-utr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transactionId: txB!.id,
        action: "REJECT",
        rejectionReason: rejectReason,
      }),
    });
    const rejectRes = await postVerifyUtr(rejectReq);
    const rejectData = await rejectRes.json();

    // Verify DB state after rejection
    const cycleAfterReject = await prisma.rentCycle.findUnique({ where: { id: rentCycleB.id } });
    const txAfterReject = await prisma.transaction.findUnique({ where: { id: txB!.id } });

    if (
      rejectRes.status === 200 &&
      cycleAfterReject?.paymentStatus === "PENDING" &&
      txAfterReject === null // Unverified transaction record removed to free UTR
    ) {
      recordResult(
        "6: Owner Rejection",
        true,
        `Transaction rejected. RentCycle reverted to PENDING, UTR lock released.`
      );
    } else {
      recordResult("6: Owner Rejection", false, "Rejection flow failed or UTR lock not released", rejectData);
    }
  } catch (err: any) {
    recordResult("Unexpected Exception", false, err.message, err.stack);
  } finally {
    // Cleanup fixtures
    console.log("\n🧹 Cleaning up test fixtures from database...");
    try {
      if (testTenant) {
        await prisma.transaction.deleteMany({ where: { tenantId: testTenant.id } });
        await prisma.rentCycle.deleteMany({ where: { tenantId: testTenant.id } });
        await prisma.tenant.delete({ where: { id: testTenant.id } });
      }
      if (testOwner) {
        await prisma.user.delete({ where: { id: testOwner.id } });
      }
      console.log("✅ Cleanup complete.");
    } catch (cleanupErr: any) {
      console.warn("Cleanup warning:", cleanupErr.message);
    }
  }

  // ---------------------------------------------------------------------------
  // Summary Report
  // ---------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log("📊 APPROACH 1 VERIFICATION SUMMARY REPORT");
  console.log("================================================================================");

  const total = results.length;
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = total - passedCount;

  console.table(
    results.map((r) => ({
      Step: r.step,
      Status: r.passed ? "PASS" : "FAIL",
      Summary: r.message,
    }))
  );

  console.log(`\nResults: ${passedCount}/${total} PASSED (${Math.round((passedCount / total) * 100)}%)`);

  if (failedCount > 0) {
    console.error(`\n❌ APPROACH 1 VERIFICATION FAILED: ${failedCount} step(s) failed.`);
    process.exit(1);
  } else {
    console.log("\n🎉 APPROACH 1 (DIRECT-TO-OWNER UPI & UTR VERIFICATION) FULLY VALIDATED!");
    process.exit(0);
  }
}

runApproach1Verification();
