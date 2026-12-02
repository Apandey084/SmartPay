/**
 * Strongly typed service for integrating with Phase 1 Python FastAPI ML Engine.
 * Predicts payment delay probabilities and maps them to Prisma RiskTier enums.
 */

export type MLPaymentMethod = "UPI" | "Bank Transfer" | "Cash";

export interface TenantMetrics {
  tenant_id: string;
  due_date_day: number;
  rent_amount: number;
  historical_delays_count: number;
  avg_delay_days: number;
  payment_method: MLPaymentMethod;
  tenant_tenure_months: number;
  monthly_income_approx: number;
}

export type RiskTierEnum = "LOW_RISK" | "MEDIUM_RISK" | "HIGH_RISK";

export interface MLPredictionResponse {
  tenant_id: string;
  delay_probability: number;
  risk_tier: "Low Risk" | "Medium Risk" | "High Risk";
  recommended_action: string;
  derived_metrics: {
    promptness_score: number;
    rent_to_income_ratio: number;
  };
}

export interface PredictionResult {
  delayProbability: number;
  riskTier: RiskTierEnum;
  recommendedAction: string;
  isFallback: boolean;
}

const DEFAULT_TIMEOUT_MS = 3000;

function getMlServiceUrl(): string {
  return process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";
}

/**
 * Normalizes Python risk tiers ("Low Risk", "Medium Risk", "High Risk")
 * to Prisma MongoDB Schema Enums ("LOW_RISK", "MEDIUM_RISK", "HIGH_RISK").
 */
function mapTierToEnum(tierString: string): RiskTierEnum {
  const normalized = tierString.toUpperCase().replace(/\s+/g, "_");
  if (normalized.includes("LOW")) return "LOW_RISK";
  if (normalized.includes("HIGH")) return "HIGH_RISK";
  return "MEDIUM_RISK";
}

function computeHeuristicRisk(metrics: TenantMetrics): PredictionResult {
  const delays = Math.max(0, Number(metrics.historical_delays_count || 0));
  const avgDelay = Math.max(0, Number(metrics.avg_delay_days || 0));
  const income = Math.max(1, Number(metrics.monthly_income_approx || metrics.rent_amount * 3.5 || 1));
  const ratio = Number(metrics.rent_amount || 0) / income;

  let prob = 0.15 + Math.min(0.45, delays * 0.14) + Math.min(0.25, avgDelay * 0.03);
  if (ratio > 0.4) prob += 0.12;
  if (metrics.payment_method === "Cash") prob += 0.08;
  prob = Number(Math.min(0.95, Math.max(0.05, prob)).toFixed(4));

  const riskTier: RiskTierEnum =
    prob >= 0.65 ? "HIGH_RISK" : prob >= 0.35 ? "MEDIUM_RISK" : "LOW_RISK";

  const recommendedAction =
    riskTier === "HIGH_RISK"
      ? "Early personal follow-up, grace period warning, and 1-tap UPI link (Heuristic fallback)."
      : riskTier === "MEDIUM_RISK"
      ? "Proactive WhatsApp & Email reminder with 1-tap UPI link (Heuristic fallback)."
      : "Standard automated reminder 3 days prior to due date (Heuristic fallback).";

  return {
    delayProbability: prob,
    riskTier,
    recommendedAction,
    isFallback: true,
  };
}

/**
 * Calls Python FastAPI /predict-risk endpoint with 3-second AbortController timeout.
 * Gracefully falls back to deterministic rule-based scoring if ML service is unavailable.
 */
export async function predictTenantRisk(
  metrics: TenantMetrics
): Promise<PredictionResult> {
  const baseUrl = getMlServiceUrl();
  const endpoint = `${baseUrl}/predict-risk`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(metrics),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`ML microservice HTTP error ${response.status}`);
    }

    const data = (await response.json()) as MLPredictionResponse;

    return {
      delayProbability: Number(data.delay_probability.toFixed(4)),
      riskTier: mapTierToEnum(data.risk_tier),
      recommendedAction: data.recommended_action,
      isFallback: false,
    };
  } catch (error: any) {
    console.warn(
      `[mlService] Warning: ML Microservice at ${endpoint} unavailable (${error.name || error.message}). Applying deterministic heuristic fallback.`
    );
    return computeHeuristicRisk(metrics);
  }
}
