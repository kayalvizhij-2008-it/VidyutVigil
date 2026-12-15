# VidyutVigil — Predict. Prioritise. Prevent.

Predictive maintenance of distribution transformers (DTRs) for the **Odisha Energy
Innovation Challenge & Hackathon 2027 (Problem 4)** — TPCODL · TPWODL · TPNODL · TPSODL.

VidyutVigil computes a calibrated **30-day failure probability** and **Health Index (0–100)**
per DTR, attaches a **Data Confidence / Observability badge** (sparse telemetry is never
mistaken for health), explains risk with **TreeSHAP** drivers + **technician-note NLP**,
and schedules crews/spares by **Expected Net Value** under weekly constraints.

> All shipped data is **clearly-labelled synthetic/sample data** for demo & testing.
> No real-world deployment claims are made. Drop in a real DISCOM CSV (see below) to go live.

## Run it (2 commands)

### 1) Backend — FastAPI + ML (port 8000)

```bash
cd backend
pip install -r requirements.txt
python scripts/seed_and_train.py        # generates sample data, trains models, seeds SQLite
uvicorn app.main:app --reload --port 8000
```

API docs: <http://localhost:8000/docs> · Health: `GET /api/v1/health`

### 2) Frontend — Next.js (port 3000)

```bash
cd frontend
npm install
npm run dev
```

App: <http://localhost:3000> (Dashboard at `/dashboard`)

> ML packages (lightgbm / xgboost / shap) can be heavy on first install. If they are
> unavailable the API still boots: `/score/batch`, `/optimize/dispatch` and
> `/simulate/what-if` run on physics + optimiser logic, and the frontend falls back
> to labelled sample data whenever the backend is offline.

## Drop in a real DISCOM CSV

The schema adapter (`backend/app/ml/schema_adapter.py`) maps flexible column aliases to the
canonical schema — `dtr_id|transformer_id|asset_id`, `capacity_kva|rating_kva|kva`,
`feeder_load_kw|load_kw`, `ambient_temp_c`, `oil_temp_c`, `past_fault_count|fault_count`,
`maintenance_notes|remarks|technician_notes`, … Missing columns are **not hallucinated**:
they become explicit missingness flags + a Sparse/Moderate confidence badge, and thermal
values fall back to IEC priors (labelled as such).

1. Save your CSV as `backend/data/sample_odisha_dtrs.csv` (or point the seed script at it).
2. Re-run `python scripts/seed_and_train.py` — temporal split (train→val→unseen test),
   LightGBM vs baseline, calibration on validation, IsolationForest, TreeSHAP and PSI
   all re-run leak-free, and SQLite is reseeded.

Minimum useful columns: `dtr_id`, `capacity_kva`, `age_years`, `feeder_load_kw`,
`ambient_temp_c`, `past_fault_count`, `maintenance_notes`, `last_inspection_date`,
and a `target_30d_failure` label (or derive it from failure logs at the cutoff date).

## Architecture

```
Next.js frontend (3000) ──typed REST JSON──▶ FastAPI backend (8000)
  /            Landing + flowing Three.js hero          /api/v1/health
  /dashboard   Command overview (KPIs, Recharts)        /api/v1/dtrs[/{id}]
  /dashboard/dispatch  Priority queue + crew optimiser  /api/v1/score/batch
  /dashboard/twin      Digital Twin Studio (Three.js)   /api/v1/optimize/dispatch
  /dashboard/assets/[id]  Asset twin + SHAP/NLP          /api/v1/simulate/what-if
  /dashboard/simulator Model Lab + ROI What-If           /api/v1/model/metrics
                                                          /api/v1/export/work-orders.csv
ML engine: temporal LightGBM/XGBoost + isotonic calibration, IsolationForest,
TreeSHAP, TF-IDF note NLP, IEC 60076-7 hot-spot/aging physics · SQLite (Postgres-ready)
```

**Motion philosophy:** no spinning 3D models. The hero is a scroll-linked laminar
load-flow canvas; the Twin Studio renders a cutaway schematic whose streamlines
accelerate and shift teal→amber→crimson with IEC thermal stress. Both respect
`prefers-reduced-motion` and fall back to 2D gradients/SVG without WebGL.

**Responsible-AI notes:** human-in-the-loop approval on every work order; model outputs
are visually separated from editable financial assumptions; confidence badges expose
sparse-telemetry assets; no technician PII is required for scoring.

## Verification

```bash
cd backend && python scripts/seed_and_train.py   # expect PR-AUC/ROC-AUC/Brier/PSI printout + "DB populated"
curl http://localhost:8000/api/v1/health          # {"status":"ok",...}
cd ../frontend && npm run build                   # production build must pass
```
