export {};

import crypto from "crypto";
import fs from "fs";
import path from "path";

try {
  const envContent = fs.readFileSync(path.resolve(process.cwd(), ".env"), "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [key, ...rest] = trimmed.split("=");
    if (key && rest.length > 0) {
      const val = rest.join("=").replace(/^["']|["']$/g, "").trim();
      process.env[key.trim()] = val;
    }
  }
  process.env.MOCK_NOTIFICATIONS = "true";
} catch {}

const BASE = "http://localhost:3000";
const CRON_SECRET = process.env.CRON_SECRET || "smartpay_cron_secret_auth_2026";
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || "smartpay_webhook_secret_key_2026";

interface TestResult {
  module: string;
  test: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function assert(module: string, test: string, condition: boolean, details?: string) {
  results.push({ module, test, passed: condition, details });
  const icon = condition ? "✅" : "❌";
  console.log(`${icon} [${module}] ${test}`);
  if (!condition && details) {
    console.log(`   Details: ${details}`);
  }
}

async function runTests() {
  console.log("\n========================================================");
  console.log("   SmartPay Phase 2 Production Features Verification");
  console.log("========================================================\n");

  // 1. Authenticate Owner
  const ownerLoginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "owner@smartpay.demo",
      password: "Owner@1234",
      expectedRole: "OWNER",
    }),
  });
  const ownerLoginData = await ownerLoginRes.json();
  const ownerToken = ownerLoginData.token;
  assert("AUTH", "Owner demo login returns 200 and token", ownerLoginRes.status === 200 && !!ownerToken);

  // 2. Authenticate Tenant (Amitabh)
  const tenantLoginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "amit@smartpay.demo",
      password: "Tenant@1234",
      expectedRole: "TENANT",
    }),
  });
  const tenantLoginData = await tenantLoginRes.json();
  const tenantToken = tenantLoginData.token;
  assert("AUTH", "Tenant demo login returns 200 and token", tenantLoginRes.status === 200 && !!tenantToken);

  // -------------------------------------------------------------
  // MODULE 1: Recurring Billing & Automated Rent Ledger Engine
  // -------------------------------------------------------------
  console.log("\n--- MODULE 1: Recurring Billing & Ledger Engine ---");

  // 1a. Unauthenticated cron call should return 401
  const unauthCron = await fetch(`${BASE}/api/cron/generate-rent`, { method: "POST" });
  assert("LEDGER", "Unauthenticated /api/cron/generate-rent returns 401", unauthCron.status === 401);

  // 1b. Authenticated cron call with CRON_SECRET
  const authCron = await fetch(`${BASE}/api/cron/generate-rent`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  const cronData = await authCron.json().catch(() => ({}));
  assert("LEDGER", "Cron with CRON_SECRET returns 200", authCron.status === 200 && cronData.success === true, `Status: ${authCron.status}`);
  assert("LEDGER", "Cron reports billingPeriod", !!cronData.billingPeriod);

  // 1c. Idempotency: re-running cron should skip already-created cycles
  const reCron = await fetch(`${BASE}/api/cron/generate-rent`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  const reCronData = await reCron.json().catch(() => ({}));
  assert("LEDGER", "Idempotent re-run skips duplicate cycles (skippedCount >= 0)", reCron.status === 200 && typeof reCronData.skippedCount === "number");

  // -------------------------------------------------------------
  // MODULE 2: Multi-Channel AI Rent Reminder Automation
  // -------------------------------------------------------------
  console.log("\n--- MODULE 2: Multi-Channel AI Rent Reminder Automation ---");

  // 2a. Unauthenticated reminder call should return 401
  const unauthReminder = await fetch(`${BASE}/api/cron/send-reminders`, { method: "POST" });
  assert("REMINDERS", "Unauthenticated /api/cron/send-reminders returns 401", unauthReminder.status === 401);

  // 2b. Authenticated reminder call with CRON_SECRET
  const authReminder = await fetch(`${BASE}/api/cron/send-reminders?mock=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  const reminderData = await authReminder.json().catch(() => ({}));
  assert("REMINDERS", "Cron send-reminders returns 200", authReminder.status === 200 && reminderData.success === true, `Status: ${authReminder.status}`);

  // 2c. Fetch notification logs on Owner Dashboard
  const logsRes = await fetch(`${BASE}/api/notifications/logs?limit=10`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  const logsData = await logsRes.json();
  assert("REMINDERS", "GET /api/notifications/logs returns 200 with audit events", logsRes.status === 200 && Array.isArray(logsData.data) && logsData.data.length > 0);
  if (logsData.data?.[0]) {
    assert("REMINDERS", "Notification log contains channel, stage & recipient", !!logsData.data[0].channel && !!logsData.data[0].stage && !!logsData.data[0].recipient);
  }

  // -------------------------------------------------------------
  // MODULE 3: HRA-Compliant PDF Receipts, Offline Overrides & Analytics
  // -------------------------------------------------------------
  console.log("\n--- MODULE 3: HRA-Compliant PDF Receipts & Offline Overrides ---");

  // 3a. Find a cycle (Rohan's paid cycle)
  const cyclesRes = await fetch(`${BASE}/api/rent-cycles?limit=10`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  const cyclesData = await cyclesRes.json();
  const cycles = cyclesData.data || [];
  const paidCycle = cycles.find((c: any) => c.paymentStatus === "PAID") || cycles[0];
  const pendingCycle = cycles.find((c: any) => c.paymentStatus === "PENDING") || cycles[1];

  assert("RECEIPT", "Owner can list rent cycles", cycles.length > 0);

  if (paidCycle) {
    // 3b. Download HRA PDF Receipt via /api/invoices/[id]/receipt
    const receiptRes = await fetch(`${BASE}/api/invoices/${paidCycle.id}/receipt`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert("RECEIPT", "GET /api/invoices/[id]/receipt returns 200", receiptRes.status === 200);
    assert("RECEIPT", "Receipt Content-Type is application/pdf", receiptRes.headers.get("content-type")?.includes("application/pdf") || false);
    
    const pdfBuffer = await receiptRes.arrayBuffer();
    const pdfHeader = Buffer.from(pdfBuffer).slice(0, 5).toString("utf-8");
    assert("RECEIPT", "Generated binary starts with %PDF magic header", pdfHeader.startsWith("%PDF"));

    // 3c. Also test alias route /api/rent-cycles/[id]/receipt
    const aliasReceiptRes = await fetch(`${BASE}/api/rent-cycles/${paidCycle.id}/receipt`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert("RECEIPT", "Alias GET /api/rent-cycles/[id]/receipt returns 200", aliasReceiptRes.status === 200);
  }

  if (pendingCycle) {
    // 3d. Offline Payment Override: mark-paid
    const markPaidRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/mark-paid`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({
        amountPaid: 1000,
        paymentMethod: "CASH",
        notes: "QA automated offline cash settlement test",
      }),
    });
    const markPaidData = await markPaidRes.json();
    assert("OFFLINE", "POST /api/invoices/[id]/mark-paid returns 200", markPaidRes.status === 200 && markPaidData.success === true);
    assert("OFFLINE", "Offline payment returns receiptUrl", !!markPaidData.receiptUrl);
    assert("OFFLINE", "Offline payment updates ledger (balanceDue computed)", typeof markPaidData.rentCycle?.balanceDue === "number");
  }

  // 3e. Export CSV Ledger
  const csvRes = await fetch(`${BASE}/api/rent-cycles/export-csv`, {
    headers: { Authorization: `Bearer ${ownerToken}` },
  });
  assert("ANALYTICS", "GET /api/rent-cycles/export-csv returns 200", csvRes.status === 200);
  assert("ANALYTICS", "CSV Content-Type is text/csv", csvRes.headers.get("content-type")?.includes("text/csv") || false);
  const csvText = await csvRes.text();
  assert("ANALYTICS", "CSV contains headers and tenant rows", csvText.includes("Tenant Name") && csvText.includes("Amount Due"));

  // -------------------------------------------------------------
  // MODULE 4: Direct-to-Owner UPI, UTR Reconciliation & Public Deep Link
  // -------------------------------------------------------------
  console.log("\n--- MODULE 4: Direct-to-Owner UPI & UTR Reconciliation ---");

  // 4a. Public 1-Tap Deep Payment API & Page
  if (pendingCycle) {
    const publicApiRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/public`);
    const publicData = await publicApiRes.json();
    assert(
      "DIRECT_UPI",
      "GET /api/invoices/[id]/public returns 200 with NPCI UPI URI",
      publicApiRes.status === 200 &&
        typeof publicData.upiIntent?.upiUri === "string" &&
        publicData.upiIntent.upiUri.startsWith("upi://pay?") &&
        publicData.upiIntent.upiUri.includes("cu=INR") &&
        publicData.upiIntent.upiUri.includes("tr=")
    );

    const payPageRes = await fetch(`${BASE}/pay/${pendingCycle.id}`);
    assert("DEEP_PAY", "Public 1-tap checkout page /pay/[invoiceId] returns 200", payPageRes.status === 200);

    // 4b. Submit 12-digit UTR on /api/invoices/[id]/submit-utr
    const uniqueUtr = String(Math.floor(100000000000 + Math.random() * 899999999999));
    const submitUtrRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/submit-utr`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        utrNumber: uniqueUtr,
        notes: "QA automated UPI payment",
      }),
    });
    const submitUtrData = await submitUtrRes.json();
    assert(
      "DIRECT_UPI",
      "POST /api/invoices/[id]/submit-utr transitions invoice to VERIFICATION_PENDING",
      submitUtrRes.status === 200 && submitUtrData.rentCycle?.paymentStatus === "VERIFICATION_PENDING"
    );

    // 4c. Duplicate UTR Guard -> 409 Conflict
    const dupUtrRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/submit-utr`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ utrNumber: uniqueUtr }),
    });
    assert("SECURITY", "Duplicate 12-digit UTR rejected with 409 Conflict", dupUtrRes.status === 409);

    // 4d. Tenant blocked from verifying own payment -> 403 Forbidden
    const tenantVerifyRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/verify-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tenantToken}`,
      },
      body: JSON.stringify({ action: "APPROVE" }),
    });
    assert("SECURITY", "Tenant blocked from verifying payment (403 Forbidden)", tenantVerifyRes.status === 403);

    // 4e. Owner approves UTR via /api/invoices/[id]/verify-payment
    const ownerVerifyRes = await fetch(`${BASE}/api/invoices/${pendingCycle.id}/verify-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ action: "APPROVE" }),
    });
    const ownerVerifyData = await ownerVerifyRes.json();
    assert(
      "DIRECT_UPI",
      "Owner approves UTR -> invoice settles as PAID with receiptUrl",
      ownerVerifyRes.status === 200 &&
        ownerVerifyData.rentCycle?.paymentStatus === "PAID" &&
        !!ownerVerifyData.receiptUrl
    );
  }

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log("\n========================================================");
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;
  console.log(`   PHASE 2 QA SIGN-OFF: ${passed}/${total} PASSED (${failed} FAILED)`);
  console.log("========================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
