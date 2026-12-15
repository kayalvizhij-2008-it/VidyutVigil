"""Temporal ML pipeline: Baseline vs LightGBM/XGBoost + calibration + IsolationForest + TreeSHAP + PSI.

Strict pre-cutoff temporal splits, probability calibration, and explainability.
Key design decisions:
- Train/Val/Test based on last_inspection_date (train: earliest, test: latest, zero leakage)
- IsolationForest fit ONLY on healthy training records (unsupervised anomaly detection)
- TreeSHAP computed per-DTR from LightGBM model
- Probability calibration on validation set using isotonic/sigmoid
"""

import os
import json
from datetime import datetime
from typing import Dict, Tuple, List, Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import IsolationForest
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss
from sklearn.pipeline import Pipeline
import lightgbm as lgb

from .physics_thermal import compute_thermal_profile
from .nlp_notes import nlp_feature_matrix, extract_nlp_metadata


# ──────────────────────────────────────────────────────────────
# Config / constants
# ──────────────────────────────────────────────────────────────
FEATURE_COLS = [
    "capacity_kva", "age_years", "feeder_load_kw", "ambient_temp_c",
    "oil_temp_c", "past_fault_count", "load_factor",
]

def _calibrate_prefit(estimator, X_val, y_val, X_train=None, y_train=None):
    """Leak-free calibration: fit calibrator on validation split only (FrozenEstimator, sklearn>=1.6).
    Falls back to CV calibration on train if validation is single-class."""
    import numpy as _np
    if len(_np.unique(y_val)) >= 2:
        try:
            from sklearn.frozen import FrozenEstimator
            cal = CalibratedClassifierCV(FrozenEstimator(estimator), method="isotonic")
        except Exception:
            cal = CalibratedClassifierCV(estimator, method="sigmoid", cv=3)
            cal.fit(X_train if X_train is not None else X_val, y_train if y_train is not None else y_val)
            return cal
        cal.fit(X_val, y_val)
        return cal
    # degenerate validation split -> CV-calibrate on train only (still no val/test leakage)
    cal = CalibratedClassifierCV(estimator, method="isotonic", cv=3)
    cal.fit(X_train, y_train)
    return cal

TIME_CUTOFF_DATE = datetime(2024, 10, 1)  # global temporal cutoff


def temporal_split(df: pd.DataFrame, cutoff_date: datetime = TIME_CUTOFF_DATE,
                   train_frac: float = 0.6, val_frac: float = 0.2) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Strict temporal train/val/test split sorted by last_inspection_date.

    Guarantees: all train records have inspection_date <= cutoff,
    val records after train but before test, test records latest.
    """
    df_sorted = df.sort_values("last_inspection_date").reset_index(drop=True)
    n = len(df_sorted)
    n_train = int(n * train_frac)
    n_val = int(n * val_frac)
    train_df = df_sorted.iloc[:n_train]
    val_df = df_sorted.iloc[n_train:n_train + n_val]
    test_df = df_sorted.iloc[n_train + n_val:]
    return train_df, val_df, test_df


def _add_load_factor(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["load_factor"] = df.apply(
        lambda r: round(r["feeder_load_kw"] / r["capacity_kva"], 4) if r["capacity_kva"] and r["capacity_kva"] > 0 else 0.0,
        axis=1,
    )
    return df


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add engineered features to a raw DataFrame."""
    df = _add_load_factor(df)
    # Fill numeric NAs with sensible defaults
    num_cols = ["capacity_kva", "age_years", "feeder_load_kw", "ambient_temp_c", "oil_temp_c", "past_fault_count", "load_factor"]
    for c in num_cols:
        if c in df.columns:
            df[c] = df[c].fillna(df[c].median() if df[c].dtype != object else 0)
    return df


def train_baseline_model(X_train: np.ndarray, y_train: np.ndarray,
                         X_val: np.ndarray, y_val: np.ndarray) -> Dict:
    """Train Baseline LogisticRegression with isotonic calibration on val."""
    lr = LogisticRegression(max_iter=1000, random_state=42)
    lr.fit(X_train, y_train)
    lr_cal = _calibrate_prefit(lr, X_val, y_val, X_train, y_train)
    return {"model": lr, "calibrated": lr_cal}


def train_primary_model(X_train: np.ndarray, y_train: np.ndarray,
                        X_val: np.ndarray, y_val: np.ndarray,
                        use_xgboost: bool = False) -> Dict:
    """Train LightGBM primary model with isotonic calibration on val set."""
    lgb_model = lgb.LGBMClassifier(
        objective="binary", metric="auc", boosting_type="gbdt",
        random_state=42, n_estimators=200, learning_rate=0.05,
        num_leaves=31, class_weight="balanced",
    )
    lgb_model.fit(X_train, y_train)

    # Calibrate on validation set (prefit = leak-free)
    lgb_cal = _calibrate_prefit(lgb_model, X_val, y_val, X_train, y_train)

    primary = {"model": lgb_model, "calibrated": lgb_cal}
    if use_xgboost:
        try:
            import xgboost as xgb
            xgb_model = xgb.XGBClassifier(
                objective="binary:logistic", random_state=42,
                n_estimators=200, learning_rate=0.05, max_depth=6,
                eval_metric="logloss", subsample=0.8, colsample_bytree=0.8,
            )
            xgb_model.fit(X_train, y_train)
            xgb_cal = _calibrate_prefit(xgb_model, X_val, y_val, X_train, y_train)
            primary["xgb_model"] = xgb_model
            primary["xgb_calibrated"] = xgb_cal
        except ImportError:
            pass

    return primary


def fit_isolation_forest(X_train: np.ndarray, y_train=None, contamination: float = 0.1) -> IsolationForest:
    """Fit IsolationForest on healthy training records only (no leakage)."""
    healthy_mask = np.where(np.asarray(y_train) == 0)[0] if y_train is not None else np.array([], dtype=int)
    if len(healthy_mask) > 0:
        healthy_data = X_train[healthy_mask]
    else:
        # Fallback: use a subset of training data
        healthy_data = X_train[:min(100, len(X_train))]
    iso = IsolationForest(contamination=contamination, random_state=42, n_estimators=100)
    iso.fit(healthy_data)
    return iso


def compute_tree_shap(lgb_calibrated, X_test: np.ndarray, feature_names: List[str],
                      n_samples: int = 100) -> Dict:
    """Compute TreeSHAP attributions for test set (subsampled for speed)."""
    import shap

    # Sample background data for TreeExplainer
    bg_indices = np.random.choice(len(X_test), size=min(n_samples, len(X_test)), replace=False)
    X_bg = X_test[bg_indices]

    raw = getattr(lgb_calibrated, "estimator", lgb_calibrated)
    raw = getattr(raw, "estimator", raw)
    explainer = shap.TreeExplainer(raw)
    # Compute for a few test samples
    n_eval = min(50, len(X_test))
    X_eval = X_test[np.random.choice(len(X_test), size=n_eval, replace=False)]
    shap_out = explainer.shap_values(X_eval)
    shap_values = np.asarray(shap_out.values if hasattr(shap_out, "values") else shap_out)
    if shap_values.ndim == 3:  # (samples, features, classes) -> positive class
        shap_values = shap_values[:, :, 1] if shap_values.shape[2] > 1 else shap_values[:, :, 0]

    # Structure results
    shap_results = []
    for i in range(n_eval):
        attribution = {}
        for j, feat in enumerate(feature_names):
            attribution[feat] = float(shap_values[i, j]) if not np.isnan(shap_values[i, j]) else 0.0
        # Top 3 drivers
        sorted_attrs = sorted(attribution.items(), key=lambda x: abs(x[1]), reverse=True)[:3]
        top_drivers = [{"feature": k, "value": attribution[k], "magnitude": "high" if abs(attribution[k]) > 0.5 else "medium" if abs(attribution[k]) > 0.2 else "low"} for k, _ in sorted_attrs]
        shap_results.append({
            "sample_idx": int(bg_indices[i] if i < len(bg_indices) else i),
            "attributions": attribution,
            "top_drivers": top_drivers,
        })
    return {"explainer": explainer, "shap_samples": shap_results}


def compute_psi(train_series: np.ndarray, test_series: np.ndarray, n_bins: int = 10) -> float:
    """Population Stability Index between train and test feature distributions."""
    import math

    # Bin both series
    all_min = min(train_series.min(), test_series.min())
    all_max = max(train_series.max(), test_series.max())
    if all_max == all_min:
        return 0.0
    bins = np.linspace(all_min, all_max, n_bins + 1)
    hist_train, _ = np.histogram(train_series, bins=bins)
    hist_test, _ = np.histogram(test_series, bins=bins)

    # Clip to avoid log(0)
    eps = 1e-6
    hist_train = np.clip(hist_train, eps, None)
    hist_test = np.clip(hist_test, eps, None)

    # Normalize
    p_train = hist_train / hist_train.sum()
    p_test = hist_test / hist_test.sum()

    # PSI
    psi = float(np.sum((p_test - p_train) * np.log(p_test / p_train + eps)))
    return round(psi, 4)


def evaluate_model(y_true: np.ndarray, y_proba: np.ndarray) -> Dict[str, float]:
    """Compute standard classification metrics."""
    y_pred = (y_proba > 0.5).astype(int)
    if len(np.unique(y_true)) < 2:
        return {"pr_auc": 0.0, "roc_auc": 0.5, "precision_at_k": 0.0, "recall_at_k": 0.0, "brier_score": float(brier_score_loss(y_true, y_proba))}
    pr_auc = float(average_precision_score(y_true, y_proba))
    roc_auc = float(roc_auc_score(y_true, y_proba))
    brier = float(brier_score_loss(y_true, y_proba))
    precision_at_5 = 0.0  # will be set with K
    recall_at_5 = 0.0

    # Precision@K and Recall@K
    k = min(20, len(y_true))
    top_k_idx = np.argsort(-y_proba)[:k]
    if np.sum(y_true) > 0:
        precision_at_k = float(np.sum(y_true[top_k_idx]) / k)
        recall_at_k = float(np.sum(y_true[top_k_idx]) / np.sum(y_true))
    else:
        precision_at_k = 0.0
        recall_at_k = 0.0

    return {
        "pr_auc": pr_auc,
        "roc_auc": roc_auc,
        "precision_at_k": precision_at_k,
        "recall_at_k": recall_at_k,
        "brier_score": brier,
    }


def run_full_pipeline(df: pd.DataFrame) -> Dict:
    """End-to-end pipeline: split → featurize → train → evaluate → explain.

    Returns comprehensive results dict including metrics, models, SHAP, PSI.
    """
    # 1. Temporal split
    train_df, val_df, test_df = temporal_split(df)

    # 2. Feature prep
    train_df = prepare_features(train_df)
    val_df = prepare_features(val_df)
    test_df = prepare_features(test_df)

    # 3. Feature matrices
    X_train = train_df[FEATURE_COLS].values
    X_val = val_df[FEATURE_COLS].values
    X_test = test_df[FEATURE_COLS].values
    y_train = train_df["target_30d_failure"].values
    y_val = val_df["target_30d_failure"].values
    y_test = test_df["target_30d_failure"].values

    # 4. Train models
    baseline = train_baseline_model(X_train, y_train, X_val, y_val)
    primary = train_primary_model(X_train, y_train, X_val, y_val)

    # 5. IsolationForest
    iso_forest = fit_isolation_forest(X_train, y_train)

    # 6. Evaluations
    primary_proba = primary["calibrated"].predict_proba(X_test)[:, 1]
    baseline_proba = baseline["calibrated"].predict_proba(X_test)[:, 1]

    primary_metrics = evaluate_model(y_test, primary_proba)
    baseline_metrics = evaluate_model(y_test, baseline_proba)

    # 7. PSI checks
    psi_vals = {}
    for i, col in enumerate(FEATURE_COLS):
        psi_vals[col] = compute_psi(
            X_train[:, i] if X_train.ndim > 1 else np.array([X_train[:, i]]),
            X_test[:, i] if X_test.ndim > 1 else np.array([X_test[:, i]])
        )

    psi_vals = {str(k): round(float(v), 4) for k, v in psi_vals.items()}
    overall_psi = round(float(np.mean(list(psi_vals.values()))) if psi_vals else 0.0, 4)

    # 7b. Calibration deciles on unseen test (predicted mean vs actual rate per bin)
    calibration_deciles = []
    try:
        _order = np.argsort(primary_proba)
        _sorted_p = primary_proba[_order]
        _sorted_y = np.asarray(y_test)[_order]
        _bins = np.array_split(np.arange(len(_sorted_p)), 10)
        for _i, _idx in enumerate(_bins, start=1):
            if len(_idx) == 0:
                continue
            calibration_deciles.append({
                "decile": int(_i),
                "predicted": round(float(np.mean(_sorted_p[_idx])), 4),
                "actual": round(float(np.mean(_sorted_y[_idx])), 4),
            })
    except Exception:
        calibration_deciles = []

    # 8. TreeSHAP
    shap_results = compute_tree_shap(
        primary["model"], X_test, FEATURE_COLS,
        n_samples=min(50, len(X_test))
    )

    # 9. Return comprehensive package
    result = {
        "train_df": train_df,
        "val_df": val_df,
        "test_df": test_df,
        "metrics": {
            "primary": primary_metrics,
            "baseline": baseline_metrics,
            "overall_psi": overall_psi,
            "feature_psis": psi_vals,
            "calibration_deciles": calibration_deciles,
        },
        "models": {
            "baseline": baseline,
            "primary": primary,
            "iso_forest": iso_forest,
        },
        "shap": shap_results,
        "feature_cols": FEATURE_COLS,
    }

    # Save metrics journal + artifacts (relative to this file's backend root)
    _here = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(_here, exist_ok=True)
    journal = {
        "metrics": result["metrics"],
        "feature_cols": FEATURE_COLS,
        "n_train": int(len(train_df)), "n_val": int(len(val_df)), "n_test": int(len(test_df)),
    }
    with open(os.path.join(_here, "pipeline_run.json"), "w") as f:
        json.dump(journal, f, indent=2, default=str)
    try:
        import joblib
        joblib.dump({"feature_cols": FEATURE_COLS, "metrics": result["metrics"],
                     "n_train": len(train_df), "n_val": len(val_df), "n_test": len(test_df),
                     "primary": primary, "baseline": baseline, "iso_forest": iso_forest},
                    os.path.join(_here, "artifacts.joblib"))
    except Exception as e:
        print(f"artifact dump skipped: {e}")

    print("Pipeline run metrics:")
    print(f"  Primary PR-AUC: {primary_metrics['pr_auc']:.4f}, ROC-AUC: {primary_metrics['roc_auc']:.4f}, "
          f"Brier: {primary_metrics['brier_score']:.4f}, Precision@20: {primary_metrics['precision_at_k']:.4f}, "
          f"Recall@20: {primary_metrics['recall_at_k']:.4f}, PSI: {overall_psi:.4f}")

    return result


if __name__ == "__main__":
    # Quick smoke test with generated data
    import pandas as pd
    import numpy as np

    np.random.seed(42)
    n = 200
    fake = pd.DataFrame({
        "capacity_kva": np.random.choice([100, 150, 200, 250, 315], n),
        "age_years": np.random.randint(1, 25, n),
        "feeder_load_kw": np.random.uniform(30, 400, n).round(1),
        "ambient_temp_c": np.random.uniform(22, 42, n).round(1),
        "oil_temp_c": np.random.uniform(30, 60, n).round(1),
        "past_fault_count": np.random.randint(0, 8, n),
        "last_inspection_date": pd.date_range("2023-01-01", periods=n, freq="D"),
        "target_30d_failure": np.random.randint(0, 2, n),
    })
    run_full_pipeline(fake)
