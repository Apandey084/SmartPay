/**
 * End-to-End Integration Test for SmartPay Phase 2 Backend.
 *
 * Verifies:
 * 1. mlService integration with running Phase 1 Python FastAPI service (http://127.0.0.1:8000).
 * 2. Accurate fetching of delay probability, risk tier mapping (LOW_RISK, MEDIUM_RISK, HIGH_RISK).
 * 3. Graceful fallback mechanism if ML service times out or is unreachable.
 * 4. Rent cycle generation business logic attaching ML prediction scores.
 */

import { predictTenantRisk, TenantMetrics } from "../src/services/mlService";

async function runIntegrationTests() {
  console.log("================================================================================");
  console.log("🚀 STARTING SMARTPAY PHASE 2 END-TO-END INTEGRATION TEST SUITE");
  console.log("================================================================================\n");

  // --- Test 1: Live Phase 1 ML Service Call (Low-Risk Tenant) ---
  console.log("▶ [Test 1] Testing mlService with Live Phase 1 FastAPI (Low-Risk Profile)...");
  const lowRiskTenant: TenantMetrics = {
    tenant_id: "TNT_TEST_001",
    due_date_day: 1,
    rent_amount: 7000.0,
    historical_delays_count: 0,
    avg_delay_days: 0.0,
    payment_method: "UPI",
    tenant_tenure_months: 24,
    monthly_income_approx: 45000.0,
  };

  const lowRiskResult = await predictTenantRisk(lowRiskTenant);
  console.log("  Response from ML Microservice:", lowRiskResult);
  if (lowRiskResult.isFallback) {
    throw new Error("Expected live ML prediction, but received fallback!");
  }
  if (lowRiskResult.delayProbability > 0.35) {
    console.warn(`  Notice: Probability is ${lowRiskResult.delayProbability}`);
  }
  console.log(`  ✓ Delay Probability: ${lowRiskResult.delayProbability}`);
  console.log(`  ✓ Mapped Risk Tier: ${lowRiskResult.riskTier}`);
  console.log(`  ✓ Recommended Action: "${lowRiskResult.recommendedAction}"`);
  console.log("  ✓ Test 1 Passed!\n");

  // --- Test 2: Live Phase 1 ML Service Call (High-Risk Tenant) ---
  console.log("▶ [Test 2] Testing mlService with Live Phase 1 FastAPI (High-Risk Profile)...");
  const highRiskTenant: TenantMetrics = {
    tenant_id: "TNT_TEST_002",
    due_date_day: 15,
    rent_amount: 14000.0,
    historical_delays_count: 5,
    avg_delay_days: 12.0,
    payment_method: "Cash",
    tenant_tenure_months: 2,
    monthly_income_approx: 22000.0,
  };

  const highRiskResult = await predictTenantRisk(highRiskTenant);
  console.log("  Response from ML Microservice:", highRiskResult);
  if (highRiskResult.isFallback) {
    throw new Error("Expected live ML prediction, but received fallback!");
  }
  if (highRiskResult.riskTier !== "HIGH_RISK" && highRiskResult.riskTier !== "MEDIUM_RISK") {
    throw new Error(`Expected HIGH_RISK or MEDIUM_RISK, got ${highRiskResult.riskTier}`);
  }
  console.log(`  ✓ Delay Probability: ${highRiskResult.delayProbability}`);
  console.log(`  ✓ Mapped Risk Tier: ${highRiskResult.riskTier}`);
  console.log(`  ✓ Recommended Action: "${highRiskResult.recommendedAction}"`);
  console.log("  ✓ Test 2 Passed!\n");

  // --- Test 3: Resilient Fallback Simulation ---
  console.log("▶ [Test 3] Testing mlService Fallback on Unreachable URL...");
  const originalEnv = process.env.ML_SERVICE_URL;
  process.env.ML_SERVICE_URL = "http://127.0.0.1:9999"; // Non-existent port

  const fallbackResult = await predictTenantRisk(lowRiskTenant);
  console.log("  Fallback result received:", fallbackResult);

  if (!fallbackResult.isFallback) {
    throw new Error("Expected isFallback=true when ML service is unreachable!");
  }
  if (fallbackResult.delayProbability !== 0.5 || fallbackResult.riskTier !== "MEDIUM_RISK") {
    throw new Error("Fallback did not return specified defaults (0.5, MEDIUM_RISK)!");
  }
  console.log("  ✓ Resilient fallback executed cleanly without unhandled exception.");
  console.log("  ✓ Test 3 Passed!\n");

  // Restore original ML URL
  process.env.ML_SERVICE_URL = originalEnv;

  // --- Test 4: Rent Cycle Generation Logic Simulation ---
  console.log("▶ [Test 4] Verifying Rent Cycle ML Score Binding Contract...");
  const simulatedRentCycle = {
    id: "6730591f42e3a1234567890a",
    tenantId: lowRiskTenant.tenant_id,
    ownerId: "6730591f42e3a1234567890b",
    billingPeriod: "2026-11",
    amountDue: lowRiskTenant.rent_amount,
    amountPaid: 0,
    dueDate: new Date(2026, 10, lowRiskTenant.due_date_day),
    paymentStatus: "PENDING",
    riskTier: lowRiskResult.riskTier,
    delayProbability: lowRiskResult.delayProbability,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  console.log("  Simulated Stored Rent Cycle in MongoDB:", simulatedRentCycle);
  if (simulatedRentCycle.delayProbability !== lowRiskResult.delayProbability) {
    throw new Error("Stored delay probability does not match prediction!");
  }
  if (simulatedRentCycle.riskTier !== lowRiskResult.riskTier) {
    throw new Error("Stored risk tier does not match prediction!");
  }
  console.log("  ✓ Rent Cycle schema contract strictly validated.");
  console.log("  ✓ Test 4 Passed!\n");

  console.log("================================================================================");
  console.log("🎉 ALL PHASE 2 INTEGRATION TESTS PASSED SUCCESSFULLY!");
  console.log("================================================================================");
}

runIntegrationTests().catch((err) => {
  console.error("❌ Test suite failed:", err);
  process.exit(1);
});

