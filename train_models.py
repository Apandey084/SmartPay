"""
Model Training & Evaluation Pipeline for Intelligent Recurring Payment Management.

Performs:
1. Stratified 80/20 train/test split.
2. Preprocessor fitting on training set.
3. Training 4 candidate classifiers:
   - Logistic Regression
   - Decision Tree
   - Random Forest
   - Gradient Boosting
4. Evaluation across Precision, Recall, F1-Score, and ROC-AUC.
5. Automated selection of the top-performing model.
6. Export of preprocessor.joblib and best_delay_model.joblib artifacts.
"""

import os
import joblib

import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    accuracy_score,
    classification_report,
)
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier

from feature_engineering import (
    compute_derived_features,
    build_preprocessor,
    ALL_NUMERICAL_FEATURES,
    CATEGORICAL_FEATURES,
)


def load_and_prepare_data(csv_path: str = "tenant_payment_data.csv"):
    """Loads CSV, applies feature engineering, and splits into train/test sets."""
    if not os.path.exists(csv_path):
        raise FileNotFoundError(f"Dataset not found at {csv_path}. Run generate_data.py first.")

    df = pd.read_csv(csv_path)
    print(f"Loaded dataset from {csv_path}: {df.shape[0]} rows, {df.shape[1]} columns.")

    # Apply feature engineering
    df_enriched = compute_derived_features(df)

    # Feature columns used for modeling
    feature_cols = ALL_NUMERICAL_FEATURES + CATEGORICAL_FEATURES
    X = df_enriched[feature_cols]
    y = df_enriched["is_delayed"]

    print(f"Feature set size: {X.shape[1]} features.")
    print(f"Target distribution: {np.bincount(y)} (0: On-time, 1: Delayed)")

    # Stratified 80/20 split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    print(f"Train set: {X_train.shape[0]} samples | Test set: {X_test.shape[0]} samples")
    return X_train, X_test, y_train, y_test


def train_and_evaluate_models(X_train, X_test, y_train, y_test):
    """Trains 4 candidate classifiers and returns evaluation metrics."""
    # 1. Fit Preprocessor on Train set only (avoid data leakage)
    preprocessor = build_preprocessor()
    X_train_proc = preprocessor.fit_transform(X_train)
    X_test_proc = preprocessor.transform(X_test)

    # 2. Define Candidate Models
    candidate_models = {
        "Logistic Regression": LogisticRegression(
            max_iter=1000,
            C=1.0,
            random_state=42,
        ),
        "Decision Tree": DecisionTreeClassifier(
            max_depth=5,
            min_samples_split=10,
            min_samples_leaf=5,
            random_state=42,
        ),
        "Random Forest": RandomForestClassifier(
            n_estimators=150,
            max_depth=8,
            min_samples_split=6,
            min_samples_leaf=3,
            random_state=42,
        ),
        "Gradient Boosting": GradientBoostingClassifier(
            n_estimators=120,
            learning_rate=0.08,
            max_depth=4,
            subsample=0.85,
            random_state=42,
        ),
    }

    results = []
    trained_models = {}

    print("\n" + "=" * 80)
    print("TRAINING & EVALUATION BENCHMARK")
    print("=" * 80)

    for name, model in candidate_models.items():
        # Train
        model.fit(X_train_proc, y_train)
        trained_models[name] = model

        # Predict
        y_pred = model.predict(X_test_proc)
        y_prob = model.predict_proba(X_test_proc)[:, 1]

        # Calculate metrics
        acc = accuracy_score(y_test, y_pred)
        prec = precision_score(y_test, y_pred, zero_division=0)
        rec = recall_score(y_test, y_pred, zero_division=0)
        f1 = f1_score(y_test, y_pred, zero_division=0)
        roc_auc = roc_auc_score(y_test, y_prob)

        # Combined composite score for robust ranking (primary ROC-AUC, secondary F1)
        composite_score = (roc_auc * 0.6) + (f1 * 0.4)

        results.append({
            "Model": name,
            "Accuracy": acc,
            "Precision": prec,
            "Recall": rec,
            "F1-Score": f1,
            "ROC-AUC": roc_auc,
            "Composite Score": composite_score,
        })

    results_df = pd.DataFrame(results).sort_values(by=["ROC-AUC", "F1-Score"], ascending=False)
    return results_df, trained_models, preprocessor, X_test_proc, y_test


def main():
    X_train, X_test, y_train, y_test = load_and_prepare_data("tenant_payment_data.csv")

    results_df, trained_models, preprocessor, X_test_proc, y_test = train_and_evaluate_models(
        X_train, X_test, y_train, y_test
    )

    # Display comparison table
    print("\nModel Comparison Table (Sorted by ROC-AUC and F1-Score):")
    print("-" * 80)
    formatted_table = results_df.copy()
    for col in ["Accuracy", "Precision", "Recall", "F1-Score", "ROC-AUC", "Composite Score"]:
        formatted_table[col] = formatted_table[col].apply(lambda x: f"{x:.4f}")
    print(formatted_table.to_string(index=False))
    print("-" * 80)

    # Select Best Model
    best_model_name = results_df.iloc[0]["Model"]
    best_model = trained_models[best_model_name]
    best_roc_auc = results_df.iloc[0]["ROC-AUC"]
    best_f1 = results_df.iloc[0]["F1-Score"]

    print(f"\n🏆 Top-Performing Model: '{best_model_name}'")
    print(f"   ROC-AUC : {best_roc_auc:.4f}")
    print(f"   F1-Score: {best_f1:.4f}")

    # Detailed classification report of best model
    best_preds = best_model.predict(X_test_proc)
    print(f"\nDetailed Classification Report for {best_model_name}:")
    print(classification_report(y_test, best_preds, target_names=["On-time (0)", "Delayed (1)"]))

    # Save artifacts using joblib
    model_artifact_path = "best_delay_model.joblib"
    preprocessor_artifact_path = "preprocessor.joblib"

    joblib.dump(best_model, model_artifact_path)
    joblib.dump(preprocessor, preprocessor_artifact_path)

    print(f"Artifacts successfully exported:")
    print(f" - Model Binary       : {model_artifact_path}")
    print(f" - Feature Pipeline   : {preprocessor_artifact_path}")

    # Verify reload
    reloaded_model = joblib.load(model_artifact_path)
    reloaded_preprocessor = joblib.load(preprocessor_artifact_path)
    sample_preds = reloaded_model.predict_proba(reloaded_preprocessor.transform(X_test.iloc[:3]))
    print(f"Artifact verification passed: Sample delay probabilities: {np.round(sample_preds[:, 1], 4).tolist()}")


if __name__ == "__main__":
    main()

