#!/usr/bin/env python3
"""
Seed & Train Script for VidyutVigil Backend
Generates sample Odisha DTR dataset, runs temporal split, trains models,
and exports ML artifacts + SQLite database.
"""

import os, random, sys
BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_ROOT)
from datetime import datetime, timedelta
import pandas as pd
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import average_precision_score, roc_auc_score, brier_score_loss
import lightgbm as lgb
import xgboost as xgb
from sklearn.ensemble import IsolationForest
import joblib
from shap import TreeExplainer

# ──────────────────────────────────────────────────────────────
# Config
# ──────────────────────────────────────────────────────────────
N_DTRS = 200
SEED = 42
DISCOMS = ["TPCODL", "TPWODL", "TPNODL", "TPSODL"]
CSV_COLUMNS = [
    "dtr_id", "discom", "division", "circle", "sub_division", "feeder",
    "capacity_kva", "age_years", "installation_date", "last_inspection_date",
    "feeder_load_kw", "ambient_temp_c", "oil_temp_c",
    "past_fault_count", "last_fault_date", "maintenance_notes",
    "risk_score_30d", "health_index", "data_confidence",
    "latitude", "longitude", "target_30d_failure"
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

FEATURE_COLS = [
    "capacity_kva", "age_years", "feeder_load_kw", "ambient_temp_c",
    "oil_temp_c", "past_fault_count", "load_factor"
]


# ──────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────
def random_date(start="2010-01-01", end="2024-12-31"):
    st = datetime.strptime(start, "%Y-%m-%d")
    et = datetime.strptime(end, "%Y-%m-%d")
    return st + timedelta(days=random.random() * (et - st).days)


def compute_load_factor(row):
    if row["capacity_kva"] > 0:
        return round(row["feeder_load_kw"] / row["capacity_kva"], 4)
    return 0.5


def gen_dataset():
    records = []
    for i in range(N_DTRS):
        dtr_id = f"DTR-{i+1:03d}"
        dcom = random.choice(DISCOMS)
        division = f"Div-{random.randint(1,5)}"
        circle = f"Circle-{random.choice('ABCDE')}"
        sub_division = f"SubDiv-{random.randint(1,3)}"
        feeder = f"Feeder-{random.randint(1,20)}"
        capacity_kva = random.choice([100, 150, 200, 250, 315])
        age_years = random.randint(1, 25)
        installation_date = random_date().strftime("%Y-%m-%d")
        last_inspection_date = random_date("2023-01-01", "2024-12-31").strftime("%Y-%m-%d")

        load_factor = round(random.uniform(0.3, 1.4), 2)
        feeder_load_kw = round(capacity_kva * load_factor)
        ambient_temp_c = round(random.uniform(22, 42), 1)
        oil_temp_c = round(min(ambient_temp_c + 15, ambient_temp_c + load_factor * 12 + random.uniform(-5, 5)), 1)

        base_faults = int(age_years * 0.3 + load_factor * 0.8)
        past_fault_count = max(0, min(10, base_faults + random.randint(-2, 2)))

        nlp_tags = []
        if past_fault_count >= 3:
            nlp_tags.append("oil seepage")
            nlp_tags.append("frequent tripping")
        if load_factor > 1.1:
            nlp_tags.append("overheating")
        if random.random() > 0.6:
            nlp_tags.append("phase unbalance")
        if random.random() > 0.7:
            nlp_tags.append("LT fuse blow")
        if random.random() > 0.8:
            nlp_tags.append("loose jumper/bushing")
        maintenance_notes = " ".join(nlp_tags) if nlp_tags else "No issues detected, routine service"

        has_load = random.random() > 0.2
        has_oil = random.random() > 0.35
        data_confidence = "High" if (has_load and has_oil) else ("Moderate" if has_load or has_oil else "Sparse")

        lat = round(20.0 + random.random() * 3.0, 3)
        lon = round(84.0 + random.random() * 4.0, 3)

        # Physics-informed synthetic failure probability
        aging_factor = (age_years / 20.0) * (load_factor / 1.0) ** 1.5
        stochastic = random.uniform(0, 1)
        base_risk = min(95.0, 16.0 + aging_factor * 22.0 + stochastic * 14.0)
        if past_fault_count >= 4:
            base_risk = min(98.0, base_risk + 15.0)
        elif past_fault_count >= 2:
            base_risk = min(95.0, base_risk + 8.0)

        risk_pct = round(base_risk, 1)
        target_30d_failure = 1 if risk_pct > 60 else 0

        records.append({
            "dtr_id": dtr_id, "discom": dcom,
            "division": division,
            "circle": circle,
            "sub_division": sub_division,
            "feeder": feeder,
            "capacity_kva": capacity_kva,
            "age_years": age_years,
            "installation_date": installation_date,
            "last_inspection_date": last_inspection_date,
            "feeder_load_kw": feeder_load_kw,
            "ambient_temp_c": ambient_temp_c,
            "oil_temp_c": oil_temp_c,
            "past_fault_count": past_fault_count,
            "last_fault_date": "2023-01-01",
            "maintenance_notes": maintenance_notes,
            "risk_score_30d": risk_pct,
            "health_index": round(100.0 - risk_pct, 1),
            "data_confidence": data_confidence,
            "latitude": lat,
            "longitude": lon,
            "target_30d_failure": target_30d_failure,
        })
    return pd.DataFrame(records)


def main():
    random.seed(SEED)
    print("Generating synthetic Odisha DTR dataset...")
    df = gen_dataset()

    os.makedirs(os.path.join(BACKEND_ROOT, "data"), exist_ok=True)
    df.to_csv(os.path.join(BACKEND_ROOT, "data", "sample_odisha_dtrs.csv"), index=False)
    print(f"Sample CSV written: {len(df)} DTRs")

    # ── Temporal split (strict pre-cutoff) ──
    print("Performing temporal train/val/test split...")
    df_sorted = df.sort_values("last_inspection_date").reset_index(drop=True)
    n = len(df_sorted)
    n_train = int(n * 0.6)
    n_val = int(n * 0.2)
    train_df = df_sorted.iloc[:n_train]
    val_df = df_sorted.iloc[n_train:n_train + n_val]
    test_df = df_sorted.iloc[n_train + n_val:]
    print(f"Train: {len(train_df)}, Val: {len(val_df)}, Test: {len(test_df)}")

    for piece in [train_df, val_df, test_df]:
        piece["load_factor"] = piece.apply(compute_load_factor, axis=1)

    X_train = train_df[FEATURE_COLS].copy()
    X_val = val_df[FEATURE_COLS].copy()
    X_test = test_df[FEATURE_COLS].copy()
    y_train = train_df["target_30d_failure"].values
    y_val = val_df["target_30d_failure"].values
    y_test = test_df["target_30d_failure"].values

    # ── Baseline: LogisticRegression + isotonic calibration on val ──
    print("Training models...")
    lr = LogisticRegression(max_iter=1000, random_state=SEED)
    lr.fit(X_train, y_train)
    lr_calibrated = _calibrate_prefit(lr, X_val, y_val, X_train, y_train)

    # ── Primary: LightGBM (+ XGBoost fallback) ──
    lgb_model = lgb.LGBMClassifier(
        objective="binary", metric="auc", boosting_type="gbdt",
        random_state=SEED, n_estimators=200, learning_rate=0.05,
        num_leaves=31, class_weight="balanced",
    )
    lgb_model.fit(X_train, y_train)

    xgb_trained = False
    try:
        xgb_model = xgb.XGBClassifier(
            objective="binary:logistic", random_state=SEED,
            n_estimators=200, learning_rate=0.05, max_depth=6,
            eval_metric="logloss", subsample=0.8, colsample_bytree=0.8,
        )
        xgb_model.fit(X_train, y_train)
        xgb_trained = True
    except Exception as e:
        print(f"XGBoost unavailable: {e}")

    # ── IsolationForest (fit on healthy train records) ──
    print("Training IsolationForest...")
    healthy_idx = np.where(y_train == 0)[0]
    healthy_train = X_train.iloc[healthy_idx] if len(healthy_idx) > 0 else X_train.iloc[: min(100, len(X_train))]
    iso_forest = IsolationForest(contamination=0.1, random_state=SEED, n_estimators=100)
    iso_forest.fit(healthy_train)

    # ── Calibration of LightGBM on val ──
    print("Calibrating LightGBM on validation...")
    lgb_calibrated = _calibrate_prefit(lgb_model, X_val, y_val, X_train, y_train)

    # ── TreeSHAP ──
    print("Computing TreeSHAP...")
    shap_sample = X_train.sample(min(100, len(X_train)), random_state=SEED)
    explainer = TreeExplainer(lgb_model)

    # ── Metrics (unseen test) ──
    print("Evaluating unseen test set...")
    lgb_test_proba = lgb_calibrated.predict_proba(X_test)[:, 1]
    y_pred = (lgb_test_proba > 0.5).astype(int)
    pr_auc = average_precision_score(y_test, lgb_test_proba) if len(np.unique(y_test))>1 else 0.0
    roc_auc = roc_auc_score(y_test, lgb_test_proba) if len(np.unique(y_test))>1 else 0.5
    brier = brier_score_loss(y_test, lgb_test_proba)
    k = min(20, len(y_test))
    top_k = np.argsort(-lgb_test_proba)[:k]
    precision_at_k = float(np.sum(y_test[top_k]) / k)
    recall_at_k = float(np.sum(y_test[top_k]) / np.sum(y_test)) if np.sum(y_test) > 0 else 0.0

    print(f"LightGBM Calibrated - PR-AUC: {pr_auc:.4f}, ROC-AUC: {roc_auc:.4f}, "
          f"Brier: {brier:.4f}, Precision@{k}: {precision_at_k:.4f}, Recall@{k}: {recall_at_k:.4f}")

    test_anomaly = float(np.mean(iso_forest.decision_function(X_test)))
    print(f"IsolationForest mean anomaly score (test): {test_anomaly:.4f}")

    # ── PSI drift check (train vs test) — per feature, overall = mean ──
    def _psi_one(tr, te, n_bins=10):
        edges = np.unique(np.quantile(np.concatenate([tr, te]), np.linspace(0, 1, n_bins + 1)))
        if len(edges) < 3: return 0.0
        edges[0] -= 1e-9; edges[-1] += 1e-9
        ht, _ = np.histogram(tr, bins=edges); he, _ = np.histogram(te, bins=edges)
        pt = np.clip(ht / max(ht.sum(), 1), 1e-6, None); pe = np.clip(he / max(he.sum(), 1), 1e-6, None)
        return float(np.sum((pe - pt) * np.log(pe / pt)))
    feature_psis = {col: round(_psi_one(X_train[col].values.astype(float), X_test[col].values.astype(float)), 4) for col in FEATURE_COLS}
    psi_val = float(np.mean(list(feature_psis.values()))) if feature_psis else 0.0
    print(f"PSI (train vs test, mean of per-feature): {psi_val:.4f}  per-feature={feature_psis}")

    # ── Calibration deciles on unseen test (predicted mean vs actual rate) ──
    _order = np.argsort(lgb_test_proba)
    _sp = lgb_test_proba[_order]; _sy = np.asarray(y_test)[_order]
    calibration_deciles = []
    for _i, _idx in enumerate(np.array_split(np.arange(len(_sp)), 10), start=1):
        if len(_idx):
            calibration_deciles.append({"decile": int(_i), "predicted": round(float(np.mean(_sp[_idx])), 4), "actual": round(float(np.mean(_sy[_idx])), 4)})

    # ── Baseline (LogReg, calibrated) metrics on same unseen test ──
    _base_proba = lr_calibrated.predict_proba(X_test)[:, 1]
    _bk = min(20, len(y_test)); _btop = np.argsort(-_base_proba)[:_bk]
    baseline_metrics = {
        "pr_auc": float(average_precision_score(y_test, _base_proba)) if len(np.unique(y_test)) > 1 else 0.0,
        "roc_auc": float(roc_auc_score(y_test, _base_proba)) if len(np.unique(y_test)) > 1 else 0.5,
        "precision_at_k": float(np.sum(y_test[_btop]) / _bk),
        "recall_at_k": float(np.sum(y_test[_btop]) / np.sum(y_test)) if np.sum(y_test) > 0 else 0.0,
        "brier_score": float(brier_score_loss(y_test, _base_proba)),
    }
    print(f"Baseline LogReg - PR-AUC: {baseline_metrics['pr_auc']:.4f}, ROC-AUC: {baseline_metrics['roc_auc']:.4f}, Brier: {baseline_metrics['brier_score']:.4f}")

    # ── Save artifacts ──
    print("Saving ML artifacts...")
    os.makedirs(os.path.join(BACKEND_ROOT, "app", "ml"), exist_ok=True)
    joblib.dump({
        "feature_cols": FEATURE_COLS,
        "models": {"lr_calibrated": lr_calibrated, "lgb_calibrated": lgb_calibrated},
        "baseline": lr,
        "lgb_model": lgb_model,
        "iso_forest": iso_forest,
        "shap_explainer": explainer,
        "shap_sample": shap_sample,
        "train_df": train_df,
        "val_df": val_df,
        "test_df": test_df,
        "metrics": {
            "pr_auc": float(pr_auc), "roc_auc": float(roc_auc),
            "precision_at_k": precision_at_k, "recall_at_k": recall_at_k,
            "brier": float(brier), "psi": psi_val,
        },
    }, os.path.join(BACKEND_ROOT, "app", "ml", "artifacts.joblib"))

    print("Artifacts saved")
    import json as _json
    _journal={"metrics":{"primary":{"pr_auc":float(pr_auc),"roc_auc":float(roc_auc),"precision_at_k":precision_at_k,"recall_at_k":recall_at_k,"brier_score":float(brier)},"baseline":baseline_metrics,"overall_psi":float(psi_val),"feature_psis":feature_psis,"calibration_deciles":calibration_deciles},"feature_cols":FEATURE_COLS,"n_train":int(len(train_df)),"n_val":int(len(val_df)),"n_test":int(len(test_df))}
    open(os.path.join(BACKEND_ROOT,"app","ml","pipeline_run.json"),"w").write(_json.dumps(_journal,indent=2))

    # ── Per-DTR TreeSHAP attributions (stored for the API to serve) ──
    print("Computing per-DTR TreeSHAP...")
    shap_by_dtr = {}
    try:
        from shap import TreeExplainer as _TE
        _expl = _TE(lgb_model)
        _df_feat = df.copy()
        _df_feat["load_factor"] = _df_feat.apply(compute_load_factor, axis=1)
        _Xall = _df_feat[FEATURE_COLS]
        _sv = _expl.shap_values(_Xall)
        _sv = np.asarray(_sv)
        if _sv.ndim == 3:
            _sv = _sv[:, :, 1] if _sv.shape[2] > 1 else _sv[:, :, 0]
        for _i, (_idx, _row) in enumerate(_df_feat.iterrows()):
            _attrs = {FEATURE_COLS[_j]: float(_sv[_i, _j]) for _j in range(len(FEATURE_COLS))}
            _top = sorted(_attrs.items(), key=lambda x: abs(x[1]), reverse=True)[:3]
            shap_by_dtr[_row["dtr_id"]] = [
                {"feature": _k, "value": round(_v, 3),
                 "magnitude": "high" if abs(_v) > 0.5 else ("medium" if abs(_v) > 0.2 else "low")}
                for _k, _v in _top
            ]
    except Exception as _e:
        print(f"per-DTR SHAP skipped: {_e}")

    # SQLite DB (uses app.db models)
    print("Setting up SQLite database...")
    from app.db import DTRMaster, SessionLocal, Base, engine
    Base.metadata.create_all(engine)
    session = SessionLocal()
    session.query(DTRMaster).delete()
    session.commit()
    for _, row in df.iterrows():
        import json as _json
        session.add(DTRMaster(dtr_id=row["dtr_id"], discom=row.get("discom",""), division=row["division"], circle=row["circle"], sub_division=row["sub_division"], feeder=row["feeder"], capacity_kva=row["capacity_kva"], age_years=row["age_years"], installation_date=pd.to_datetime(row["installation_date"]), last_inspection_date=pd.to_datetime(row["last_inspection_date"]), feeder_load_kw=row["feeder_load_kw"], ambient_temp_c=row["ambient_temp_c"], oil_temp_c=row["oil_temp_c"], past_fault_count=row["past_fault_count"], last_fault_date=pd.to_datetime(row["last_fault_date"]), maintenance_notes=row["maintenance_notes"], risk_score_30d=row["risk_score_30d"], health_index=row["health_index"], data_confidence=row["data_confidence"], latitude=row["latitude"], longitude=row["longitude"], target_30d_failure=row["target_30d_failure"], shap_json=_json.dumps(shap_by_dtr.get(row["dtr_id"], []))))
    session.commit()
    print(session.query(DTRMaster).count(), "DTR records in DB")

    # Seed per-DTR history (6 monthly snapshots) for the asset-inspector trend chart
    print("Seeding DTR history...")
    from app.db import DTRHistory
    import random as _r
    _r.seed(SEED)
    session2 = SessionLocal()
    session2.query(DTRHistory).delete()
    session2.commit()
    for _, row in df.iterrows():
        base_load = float(row["feeder_load_kw"])
        for m in range(6):
            drift = 1.0 + (m / 6.0) * (0.22 if int(row["past_fault_count"] or 0) >= 3 else 0.05)
            seasonal = 1.0 + 0.12 * _r.uniform(-1, 1)
            session2.add(DTRHistory(
                dtr_id=row["dtr_id"],
                record_date=pd.to_datetime(row["last_inspection_date"]) - pd.Timedelta(days=(6 - m) * 30),
                feeder_load_kw=round(base_load * drift * seasonal, 1),
                ambient_temp_c=float(row["ambient_temp_c"]),
                oil_temp_c=float(row["oil_temp_c"]),
                fault_count_delta=1 if (m > 3 and int(row["past_fault_count"] or 0) >= 3) else 0,
                notes_snapshot=row["maintenance_notes"],
            ))
    session2.commit()
    print(session2.query(DTRHistory).count(), "history rows in DB")
    session2.close()
    session.close()
    print("Seed & train complete. Artifacts, DB, and CSV ready.")


if __name__ == "__main__":
    main()
