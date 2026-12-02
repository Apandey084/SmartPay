"""
Dataset Generation Script for Intelligent Recurring Payment Management Platform.
Generates reproducible synthetic rental payment records with realistic tenant risk profiles.
"""

import numpy as np
import pandas as pd


def generate_synthetic_data(n_samples: int = 2000, random_seed: int = 42) -> pd.DataFrame:
    """
    Generate synthetic rental payment dataset.

    Parameters:
        n_samples (int): Number of records to generate (default 2000, >= 1500).
        random_seed (int): Seed for reproducibility.

    Returns:
        pd.DataFrame: Synthetic dataset saved to tenant_payment_data.csv.
    """
    np.random.seed(random_seed)

    # 1. Tenant IDs
    tenant_ids = [f"TNT_{i:05d}" for i in range(1, n_samples + 1)]

    # 2. Due Date Day (typical rental cycles: 1st, 5th, 10th, 15th)
    due_date_options = [1, 5, 10, 15]
    due_date_probs = [0.45, 0.25, 0.20, 0.10]
    due_date_day = np.random.choice(due_date_options, size=n_samples, p=due_date_probs)

    # 3. Rent Amount (₹5,000 to ₹15,000)
    # Generate discrete realistic rental slabs
    rent_amount = np.random.choice(
        np.arange(5000, 15500, 500),
        size=n_samples
    ).astype(float)

    # 4. Tenant Tenure in months (1 to 48 months)
    # Mixture: newer tenants (higher churn/uncertainty) and long-term loyal tenants
    tenant_tenure_months = np.random.randint(1, 49, size=n_samples)

    # 5. Approximate Monthly Income (₹15,000 to ₹80,000)
    # Income typically scales with rent (e.g. 2.5x to 6x rent)
    income_multiplier = np.random.uniform(2.2, 5.8, size=n_samples)
    monthly_income_approx = np.round(rent_amount * income_multiplier, -2)
    # Clip to realistic lower and upper bounds
    monthly_income_approx = np.clip(monthly_income_approx, 15000.0, 95000.0)

    # 6. Payment Method (UPI, Bank Transfer, Cash)
    payment_methods = ["UPI", "Bank Transfer", "Cash"]
    payment_method_probs = [0.55, 0.35, 0.10]
    payment_method = np.random.choice(payment_methods, size=n_samples, p=payment_method_probs)

    # 7. Historical Delays Count (integer 0 to 12)
    # Most tenants have 0-2 delays; some have chronic delays
    raw_delays = np.random.negative_binomial(n=1.5, p=0.45, size=n_samples)
    # Bound historical delays by tenure (cannot have more delays than tenure months)
    historical_delays_count = np.minimum(raw_delays, np.maximum(0, tenant_tenure_months - 1))

    # 8. Average Delay Days (float)
    # If historical_delays_count == 0, avg_delay_days is 0.0; otherwise log-normal/gamma distributed
    avg_delay_days = np.zeros(n_samples, dtype=float)
    has_delays = historical_delays_count > 0
    num_with_delays = np.sum(has_delays)

    if num_with_delays > 0:
        # Delays typically range from 1 to 20 days
        delay_durations = np.random.gamma(shape=2.5, scale=2.8, size=num_with_delays)
        # Cap between 1.0 and 30.0 days and round to 1 decimal place
        avg_delay_days[has_delays] = np.round(np.clip(delay_durations, 1.0, 30.0), 1)

    # 9. Compute Probabilistic Target Variable (is_delayed)
    # Base risk derived from:
    # + historical_delays_count (strong positive signal)
    # + avg_delay_days (strong positive signal)
    # - tenant_tenure_months (negative signal: established tenure reduces risk)
    # + rent_to_income_ratio (financial stress signal)
    # + payment_method effect (cash payers slightly higher friction)
    rent_to_income_ratio = rent_amount / monthly_income_approx

    method_risk_factor = np.where(
        payment_method == "Cash", 0.40,
        np.where(payment_method == "Bank Transfer", 0.05, -0.15)
    )

    # Latent logit formula
    latent_score = (
        -2.20
        + 0.48 * historical_delays_count
        + 0.14 * avg_delay_days
        - 0.025 * tenant_tenure_months
        + 2.80 * rent_to_income_ratio
        + method_risk_factor
        + np.random.normal(0, 0.45, size=n_samples)  # Unobserved stochastic variance
    )

    # Sigmoid function to derive true underlying probability
    prob_delayed = 1.0 / (1.0 + np.exp(-latent_score))

    # Sample binary outcome (0 = On-time, 1 = Delayed)
    is_delayed = (np.random.rand(n_samples) < prob_delayed).astype(int)

    # Assemble DataFrame
    df = pd.DataFrame({
        "tenant_id": tenant_ids,
        "due_date_day": due_date_day,
        "rent_amount": rent_amount,
        "historical_delays_count": historical_delays_count,
        "avg_delay_days": avg_delay_days,
        "payment_method": payment_method,
        "tenant_tenure_months": tenant_tenure_months,
        "monthly_income_approx": monthly_income_approx,
        "is_delayed": is_delayed
    })

    return df


if __name__ == "__main__":
    output_path = "tenant_payment_data.csv"
    print(f"Generating synthetic dataset with 2,000 records...")
    df = generate_synthetic_data(n_samples=2000, random_seed=42)

    df.to_csv(output_path, index=False)
    print(f"Dataset successfully generated and saved to '{output_path}'.")
    print(f"Dataset Shape: {df.shape}")
    print(f"Target Distribution (is_delayed):")
    print(df["is_delayed"].value_counts(normalize=True).rename({0: "On-time (0)", 1: "Delayed (1)"}))
    print("\nSample records:")
    print(df.head(5))

