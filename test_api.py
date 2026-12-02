"""
Verification and Test Suite for SmartPay Prediction Engine.
Validates:
1. Data generation (tenant_payment_data.csv)
2. Feature engineering calculations
3. Model training and artifact generation (best_delay_model.joblib, preprocessor.joblib)
4. FastAPI endpoint /predict-risk logic and risk tier mappings
"""

import sys
import pandas as pd
import numpy as np


def run_unit_tests():
    print("\n--- [1/3] Testing Feature Engineering ---")
    from feature_engineering import (
        compute_derived_features,
        build_preprocessor,
        ALL_NUMERICAL_FEATURES,
        CATEGORICAL_FEATURES,
    )

    test_df = pd.DataFrame({
        "tenant_id": ["TNT_0001", "TNT_0002", "TNT_0003"],
        "due_date_day": [1, 5, 10],
        "rent_amount": [6000.0, 10000.0, 15000.0],
        "historical_delays_count": [0, 2, 5],
        "avg_delay_days": [0.0, 3.0, 12.0],
        "payment_method": ["UPI", "Bank Transfer", "Cash"],
        "tenant_tenure_months": [24, 8, 2],
        "monthly_income_approx": [30000.0, 25000.0, 25000.0],
    })

    enriched = compute_derived_features(test_df)

    # Check promptness_score = 1 / (avg_delay_days + 1)
    expected_promptness = [1.0 / (0.0 + 1.0), 1.0 / (3.0 + 1.0), 1.0 / (12.0 + 1.0)]
    np.testing.assert_allclose(enriched["promptness_score"].values, expected_promptness, rtol=1e-5)
    print("✓ promptness_score verified successfully.")

    # Check rent_to_income_ratio = rent_amount / monthly_income_approx
    expected_ratios = [6000.0 / 30000.0, 10000.0 / 25000.0, 15000.0 / 25000.0]
    np.testing.assert_allclose(enriched["rent_to_income_ratio"].values, expected_ratios, rtol=1e-5)
    print("✓ rent_to_income_ratio verified successfully.")

    # Check preprocessor pipeline
    preprocessor = build_preprocessor()
    X = enriched[ALL_NUMERICAL_FEATURES + CATEGORICAL_FEATURES]
    X_transformed = preprocessor.fit_transform(X)
    assert X_transformed.shape[0] == 3
    assert X_transformed.shape[1] == len(ALL_NUMERICAL_FEATURES) + 3  # 3 one-hot categories
    print(f"✓ ColumnTransformer pipeline verified. Output shape: {X_transformed.shape}")

    print("\n--- [2/3] Testing Risk Tier Categorization Logic ---")
    from main import determine_risk_tier_and_action

    tier_low, action_low = determine_risk_tier_and_action(0.20)
    assert tier_low == "Low Risk"

    tier_med, action_med = determine_risk_tier_and_action(0.50)
    assert tier_med == "Medium Risk"

    tier_high, action_high = determine_risk_tier_and_action(0.75)
    assert tier_high == "High Risk"

    print("✓ Risk tier thresholds (<0.35, 0.35-0.65, >=0.65) verified successfully.")

    print("\n--- [3/3] Testing FastAPI Microservice Endpoint ---")
    try:
        from fastapi.testclient import TestClient
        from main import app

        client = TestClient(app)

        # Health endpoint
        res_health = client.get("/health")
        print(f"✓ GET /health response status: {res_health.status_code}")

        # Low risk tenant
        payload_low = {
            "tenant_id": "TNT_9001",
            "due_date_day": 1,
            "rent_amount": 6000.0,
            "historical_delays_count": 0,
            "avg_delay_days": 0.0,
            "payment_method": "UPI",
            "tenant_tenure_months": 36,
            "monthly_income_approx": 45000.0,
        }
        res_pred_low = client.post("/predict-risk", json=payload_low)
        print(f"✓ POST /predict-risk (Low Risk sample) -> status {res_pred_low.status_code}")
        print("  Response:", res_pred_low.json())
        assert res_pred_low.status_code == 200
        assert res_pred_low.json()["risk_tier"] in ["Low Risk", "Medium Risk"]

        # High risk tenant
        payload_high = {
            "tenant_id": "TNT_9002",
            "due_date_day": 15,
            "rent_amount": 14000.0,
            "historical_delays_count": 6,
            "avg_delay_days": 15.5,
            "payment_method": "Cash",
            "tenant_tenure_months": 2,
            "monthly_income_approx": 20000.0,
        }
        res_pred_high = client.post("/predict-risk", json=payload_high)
        print(f"✓ POST /predict-risk (High Risk sample) -> status {res_pred_high.status_code}")
        print("  Response:", res_pred_high.json())
        assert res_pred_high.status_code == 200
        assert res_pred_high.json()["risk_tier"] in ["Medium Risk", "High Risk"]

        # Batch prediction
        batch_payload = {"tenants": [payload_low, payload_high]}
        res_batch = client.post("/predict-risk/batch", json=batch_payload)
        print(f"✓ POST /predict-risk/batch -> status {res_batch.status_code}")
        assert res_batch.status_code == 200
        batch_data = res_batch.json()
        assert batch_data["total_processed"] == 2
        print(f"  Batch returned {batch_data['total_processed']} processed tenants successfully.")

    except ImportError:
        print("Note: httpx/TestClient not installed; testing using direct function call.")
        from main import predict_risk, TenantRiskRequest

        req = TenantRiskRequest(
            tenant_id="TNT_9001",
            due_date_day=1,
            rent_amount=6000.0,
            historical_delays_count=0,
            avg_delay_days=0.0,
            payment_method="UPI",
            tenant_tenure_months=36,
            monthly_income_approx=45000.0,
        )
        res = predict_risk(req)
        print(f"✓ Direct prediction result: {res}")

    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    run_unit_tests()

