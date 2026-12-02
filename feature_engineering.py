"""
Feature Engineering Module for Intelligent Recurring Payment Management Platform.

Implements:
1. Domain-specific derived features:
   - promptness_score = 1 / (avg_delay_days + 1)
   - rent_to_income_ratio = rent_amount / monthly_income_approx
2. Scikit-learn ColumnTransformer pipeline for scaling numerical features
   and one-hot encoding categorical features.
"""

from typing import List, Tuple
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

# Base input features
RAW_NUMERICAL_FEATURES: List[str] = [
    "due_date_day",
    "rent_amount",
    "historical_delays_count",
    "avg_delay_days",
    "tenant_tenure_months",
    "monthly_income_approx",
]

CATEGORICAL_FEATURES: List[str] = [
    "payment_method",
]

# Derived engineered features
DERIVED_NUMERICAL_FEATURES: List[str] = [
    "promptness_score",
    "rent_to_income_ratio",
]

ALL_NUMERICAL_FEATURES: List[str] = RAW_NUMERICAL_FEATURES + DERIVED_NUMERICAL_FEATURES


def compute_derived_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Computes domain-specific derived features and returns an updated copy of the DataFrame.

    Derived Features:
    - promptness_score = 1 / (avg_delay_days + 1)
    - rent_to_income_ratio = rent_amount / monthly_income_approx
    """
    df_transformed = df.copy()

    # promptness_score: higher is better (ranges from 1.0 down to near 0)
    df_transformed["promptness_score"] = 1.0 / (df_transformed["avg_delay_days"].astype(float) + 1.0)

    # rent_to_income_ratio: financial burden indicator
    df_transformed["rent_to_income_ratio"] = (
        df_transformed["rent_amount"].astype(float) / df_transformed["monthly_income_approx"].astype(float)
    )

    return df_transformed


def build_preprocessor() -> ColumnTransformer:
    """
    Builds and returns an unfitted Scikit-Learn ColumnTransformer pipeline.

    - StandardScaler is applied to all numerical attributes (raw + derived).
    - OneHotEncoder is applied to categorical attributes (e.g., payment_method).
    """
    preprocessor = ColumnTransformer(
        transformers=[
            (
                "num",
                StandardScaler(),
                ALL_NUMERICAL_FEATURES,
            ),
            (
                "cat",
                OneHotEncoder(
                    handle_unknown="ignore",
                    sparse_output=False,
                    categories=[["UPI", "Bank Transfer", "Cash"]]  # Fixed deterministic category order
                ),
                CATEGORICAL_FEATURES,
            ),
        ],
        remainder="drop",
        verbose_feature_names_out=True,
    )
    return preprocessor


def get_feature_names(preprocessor: ColumnTransformer) -> List[str]:
    """Retrieve output feature names from the fitted preprocessor."""
    try:
        return list(preprocessor.get_feature_names_out())
    except Exception:
        # Fallback if not fitted or older scikit-learn
        cat_names = [f"cat__payment_method_{cat}" for cat in ["UPI", "Bank Transfer", "Cash"]]
        num_names = [f"num__{col}" for col in ALL_NUMERICAL_FEATURES]
        return num_names + cat_names


if __name__ == "__main__":
    # Quick self-test demonstration
    sample_data = pd.DataFrame({
        "tenant_id": ["TNT_00001"],
        "due_date_day": [5],
        "rent_amount": [12000.0],
        "historical_delays_count": [2],
        "avg_delay_days": [4.5],
        "payment_method": ["UPI"],
        "tenant_tenure_months": [12],
        "monthly_income_approx": [45000.0],
    })

    enriched = compute_derived_features(sample_data)
    print("Enriched sample with derived features:")
    print(enriched[["promptness_score", "rent_to_income_ratio"]])

    prep = build_preprocessor()
    transformed = prep.fit_transform(enriched)
    print("\nTransformed feature shape:", transformed.shape)
    print("Transformed feature names:", get_feature_names(prep))

