/**
 * Automated Verification Suite for Phase 2 (Database & Backend Engine).
 *
 * Checks:
 * 1. Database Schema & Prisma Connection with MongoDB Atlas.
 * 2. Phase 1 Python FastAPI ML Engine on Port 8001.
 * 3. Route Handlers: Authentication (Register & Login) & Error Handling (400 on empty JSON).
 * 4. End-to-End Flow:
 *    - Task A: Tenant creation via /api/tenants.
 *    - Task B: Rent cycle bulk generation via /api/rent-cycles/generate.
 *    - Task C: Audit persisted RentCycle in MongoDB Atlas verifying riskTier & delayProbability.
 */

import prisma from "../src/lib/prisma";
import { POST as registerHandler } from "../src/app/api/auth/register/route";
import { POST as loginHandler } from "../src/app/api/auth/login/route";
import { POST as createTenantHandler } from "../src/app/api/tenants/route";
import { POST as generateCyclesHandler } from "../src/app/api/rent-cycles/generate/route";
import { NextRequest } from "next/server";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8001";

interface DiagnosticResult {
  prismaSync: boolean;
  mlService: boolean;
  authAndValidation: boolean;
  rentCycleAndMlPersist: boolean;
  details: Record<string, string>;
}

async function runVerification(): Promise<DiagnosticResult> {
  const result: DiagnosticResult = {
    prismaSync: false,
    mlService: false,
    authAndValidation: false,
    rentCycleAndMlPersist: false,
    details: {},
  };

  console.log("================================================================================");
  console.log("🔍 EXECUTING SMARTPAY PHASE 2 AUTOMATED VERIFICATION SUITE");
  console.log("================================================================================\n");

  // ---------------------------------------------------------------------------
  // 1. Prisma & MongoDB Atlas Connection Verification
  // ---------------------------------------------------------------------------
  console.log("▶ [Task 1] Testing Prisma & MongoDB Atlas Connection...");
  try {
    await prisma.$connect();
    const userCount = await prisma.user.count();
    const tenantCount = await prisma.tenant.count();
    const cycleCount = await prisma.rentCycle.count();

    result.prismaSync = true;
    result.details.prisma = `Connected to Atlas. Collections accessible (Users: ${userCount}, Tenants: ${tenantCount}, Cycles: ${cycleCount})`;
    console.log(`  ✓ MongoDB Atlas Connected successfully.`);
    console.log(`  ✓ Existing Collections in Atlas: Users (${userCount}), Tenants (${tenantCount}), RentCycles (${cycleCount})`);
  } catch (err: any) {
    result.details.prisma = `Atlas connection failed: ${err.message}`;
    console.error("  ❌ Prisma/MongoDB connection failed:", err.message);
  }

  // ---------------------------------------------------------------------------
  // 2. Phase 1 FastAPI ML Service Connectivity Check (Port 8001)
  // ---------------------------------------------------------------------------
  console.log(`\n▶ [Task 2] Testing Phase 1 FastAPI ML Service Connectivity on ${ML_SERVICE_URL}...`);
  try {
    const healthRes = await fetch(`${ML_SERVICE_URL}/health`);
    if (!healthRes.ok) {
      throw new Error(`Health check returned HTTP ${healthRes.status}`);
    }
    const healthData = await healthRes.json();

    // Test POST /predict-risk
    const samplePayload = {
      tenant_id: "TNT_VERIFY_001",
      due_date_day: 5,
      rent_amount: 11000.0,
      historical_delays_count: 1,
      avg_delay_days: 2.5,
      payment_method: "UPI",
      tenant_tenure_months: 12,
      monthly_income_approx: 40000.0,
    };

    const predictRes = await fetch(`${ML_SERVICE_URL}/predict-risk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(samplePayload),
    });

    if (!predictRes.ok) {
      throw new Error(`Prediction endpoint returned HTTP ${predictRes.status}`);
    }

    const predictData = await predictRes.json();

    if (
      typeof predictData.delay_probability === "number" &&
      typeof predictData.risk_tier === "string"
    ) {
      result.mlService = true;
      result.details.ml = `HTTP 200 OK: Probability=${predictData.delay_probability}, Tier=${predictData.risk_tier}, Action="${predictData.recommended_action}"`;
      console.log(`  ✓ GET ${ML_SERVICE_URL}/health -> HTTP 200 OK (${JSON.stringify(healthData)})`);
      console.log(`  ✓ POST ${ML_SERVICE_URL}/predict-risk -> HTTP 200 OK`);
      console.log(`    delay_probability: ${predictData.delay_probability}`);
      console.log(`    risk_tier: ${predictData.risk_tier}`);
    } else {
      throw new Error("Invalid payload format returned by ML microservice");
    }
  } catch (err: any) {
    result.details.ml = `ML connection error: ${err.message}`;
    console.error("  ❌ ML service check failed:", err.message);
  }

  // ---------------------------------------------------------------------------
  // 3. Backend Authentication & Route Diagnostics
  // ---------------------------------------------------------------------------
  console.log("\n▶ [Task 3] Testing Authentication & Error Handling Diagnostics...");
  let authToken = "";
  let testUserId = "";

  try {
    // 3a. Test empty body error handling (Must return 400 Bad Request, not 500)
    const emptyReq = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      body: "",
      headers: { "Content-Type": "application/json" },
    });
    const emptyRes = await registerHandler(emptyReq);
    if (emptyRes.status !== 400) {
      throw new Error(`Expected HTTP 400 on empty body, got ${emptyRes.status}`);
    }
    console.log(`  ✓ Empty JSON body safely returned HTTP 400 Bad Request (No 500 crash).`);

    // 3b. Test registration with unique email
    const timestamp = Date.now();
    const testEmail = `owner_${timestamp}@smartpay.test`;
    const testPassword = "Password@123";

    const registerReq = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Property Owner",
        email: testEmail,
        password: testPassword,
        phone: "+919876543210",
        role: "OWNER",
      }),
      headers: { "Content-Type": "application/json" },
    });

    const registerRes = await registerHandler(registerReq);
    const regData = await registerRes.json();

    if (registerRes.status !== 201 || !regData.token) {
      throw new Error(`Registration failed: ${JSON.stringify(regData)}`);
    }
    testUserId = regData.user.id;
    console.log(`  ✓ POST /api/auth/register -> HTTP 201 Created (User ID: ${testUserId})`);

    // 3c. Test login
    const loginReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
      headers: { "Content-Type": "application/json" },
    });

    const loginRes = await loginHandler(loginReq);
    const logData = await loginRes.json();

    if (loginRes.status !== 200 || !logData.token) {
      throw new Error(`Login failed: ${JSON.stringify(logData)}`);
    }
    authToken = logData.token;
    console.log(`  ✓ POST /api/auth/login -> HTTP 200 OK (JWT issued successfully).`);

    result.authAndValidation = true;
    result.details.auth = "Registration, Login, JWT issuing, and 400 empty body guard all verified.";
  } catch (err: any) {
    result.details.auth = `Auth test error: ${err.message}`;
    console.error("  ❌ Auth diagnostics failed:", err.message);
  }

  // ---------------------------------------------------------------------------
  // 4. End-to-End Integration Flow: Tenant Creation & ML Score Persistence
  // ---------------------------------------------------------------------------
  console.log("\n▶ [Task 4] Testing End-to-End Tenant Creation & ML Rent Cycle Persistence...");
  try {
    if (!authToken) {
      throw new Error("Cannot execute Task 4 without valid authentication token.");
    }

    // Task A: Create Tenant
    const tenantPayload = {
      name: "Rohan Sharma",
      phone: `9810${Math.floor(100000 + Math.random() * 900000)}`,
      email: "rohan.sharma@example.com",
      roomNo: "Room-204",
      rentAmount: 12500.0,
      dueDateDay: 5,
      leaseStart: "2025-06-01",
      status: "ACTIVE",
    };

    const tenantReq = new NextRequest("http://localhost:3000/api/tenants", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(tenantPayload),
    });

    const tenantRes = await createTenantHandler(tenantReq);
    const tenantData = await tenantRes.json();

    if (tenantRes.status !== 201 || !tenantData.tenant) {
      throw new Error(`Tenant creation failed: ${JSON.stringify(tenantData)}`);
    }

    const createdTenant = tenantData.tenant;
    console.log(`  ✓ [Task A] Tenant created in MongoDB Atlas: ID ${createdTenant.id} (${createdTenant.name}, Rent: ₹${createdTenant.rentAmount})`);

    // Task B: Generate Rent Cycle for "2026-11"
    const generateReq = new NextRequest("http://localhost:3000/api/rent-cycles/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ billingPeriod: "2026-11" }),
    });

    const genRes = await generateCyclesHandler(generateReq);
    const genData = await genRes.json();

    if (genRes.status !== 200 || !genData.data || genData.data.length === 0) {
      throw new Error(`Rent cycle generation failed: ${JSON.stringify(genData)}`);
    }

    const generatedCycle = genData.data.find((c: any) => c.tenantId === createdTenant.id);
    if (!generatedCycle) {
      throw new Error("Created tenant not found in generated rent cycles!");
    }

    console.log(`  ✓ [Task B] POST /api/rent-cycles/generate for billingPeriod '2026-11' executed.`);
    console.log(`    Generated Rent Cycle ID: ${generatedCycle.id}`);

    // Task C: Data Audit in MongoDB Atlas
    const persistedCycle = await prisma.rentCycle.findUnique({
      where: { id: generatedCycle.id },
      include: { tenant: true },
    });

    if (!persistedCycle) {
      throw new Error("RentCycle document not found in MongoDB Atlas!");
    }

    console.log(`  ✓ [Task C] Data Audit from MongoDB Atlas verified:`);
    console.log(`    - Tenant Name        : ${persistedCycle.tenant.name}`);
    console.log(`    - Billing Period     : ${persistedCycle.billingPeriod}`);
    console.log(`    - Amount Due         : ₹${persistedCycle.amountDue}`);
    console.log(`    - Risk Tier          : ${persistedCycle.riskTier}`);
    console.log(`    - Delay Probability  : ${persistedCycle.delayProbability}`);

    // Verify fields are valid
    if (
      !["LOW_RISK", "MEDIUM_RISK", "HIGH_RISK"].includes(persistedCycle.riskTier) ||
      typeof persistedCycle.delayProbability !== "number" ||
      isNaN(persistedCycle.delayProbability)
    ) {
      throw new Error("ML Risk scores not properly attached to MongoDB RentCycle!");
    }

    result.rentCycleAndMlPersist = true;
    result.details.e2e = `Persisted RentCycle in MongoDB with riskTier=${persistedCycle.riskTier} and delayProbability=${persistedCycle.delayProbability}`;
  } catch (err: any) {
    result.details.e2e = `E2E Flow error: ${err.message}`;
    console.error("  ❌ E2E Integration failed:", err.message);
  }

  // ---------------------------------------------------------------------------
  // Summary Report
  // ---------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log("📊 DIAGNOSTIC VERIFICATION SUMMARY REPORT");
  console.log("================================================================================");
  console.log(`[${result.prismaSync ? "Pass" : "Fail"}] Prisma & MongoDB Sync Status`);
  console.log(`[${result.mlService ? "Pass" : "Fail"}] FastAPI ML Service Connection (Port 8001)`);
  console.log(`[${result.authAndValidation ? "Pass" : "Fail"}] Auth / API Handlers Payload Parsing`);
  console.log(`[${result.rentCycleAndMlPersist ? "Pass" : "Fail"}] Rent Cycle Generation & ML Score Auto-Attaching`);
  console.log("================================================================================\n");

  return result;
}

runVerification()
  .then((res) => {
    const allPassed =
      res.prismaSync && res.mlService && res.authAndValidation && res.rentCycleAndMlPersist;
    if (!allPassed) {
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

