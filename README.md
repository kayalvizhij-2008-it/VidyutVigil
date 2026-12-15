VidyutVigil
Predict. Prioritise. Prevent.

VidyutVigil is a predictive maintenance and constrained dispatch intelligence platform built for Problem 4: Predictive Maintenance of Distribution Transformers in the Odisha Energy Innovation Challenge & Hackathon 2027 (organised by PanIIT Alumni India in collaboration with the Energy Department, Government of Odisha).

Overview
Distribution transformer (DTR) failures cause unscheduled customer outages, emergency field dispatches, and high repair or replacement costs across power distribution networks. In real utility environments, transformer metering can be partial, and valuable operational clues often sit inside historical fault logs and free-text technician remarks rather than continuous real-time sensor streams.

VidyutVigil turns existing transformer master data, historical failure/maintenance logs, load/metering fields (when available), and technician notes into:

Calibrated 30-Day Failure Risk & Health Scoring: Estimates 30-day failure probability, a 0–100 health index, and a Data Confidence / Observability indicator so sparse or unmetered records are never mistaken for zero risk.

Physics-Informed Thermal & Degradation Signals: Incorporates transformer loading and thermal-aging principles alongside historical fault frequency and trend features without fabricating missing sensor data.

Technician Note NLP & TreeSHAP Explainability: Extracts fault indicators from maintenance remarks and surfaces top feature contributions in plain engineering language.

Constrained Crew & Spare-DTR Dispatch Optimiser: Ranks interventions by expected avoided cost under weekly crew-day and spare-transformer limits, paired with a What-If ROI Simulator and a flowing Three.js + Recharts web workspace.

Data & Assumption Note: Sample datasets, model metrics shown before running on challenge data, and financial savings scenarios are illustrative/placeholder until connected to official challenge data or validated utility figures.

Key Features
Landing Experience (/)

Editorial overview tailored to Odisha's distribution utility context (TPCODL, TPWODL, TPNODL, TPSODL) with a scroll- and load-responsive flowing Three.js backdrop and direct entry into operational views.

Command Overview (/dashboard)

Fleet and division risk summaries, calibration/backtest visualisations, observability coverage, and high-priority transformer alerts.

Prioritised Dispatch & Resource Optimiser (/dashboard/dispatch)

Filterable transformer queue with live crew-day and spare-DTR allocation controls, human-in-the-loop approval states, and CSV work-order export.

Digital Twin & Physics Studio (/dashboard/twin)

Interactive cutaway transformer visualisation with flowing thermal/load streamlines, camera focus presets, live load/ambient stress controls, and linked NLP/SHAP evidence.

Asset Inspector (/dashboard/assets/[dtrId])

Detailed view of an individual transformer's degradation history, TreeSHAP drivers, and annotated technician notes.

Model Lab & What-If Simulator (/dashboard/simulator)

Side-by-side comparison of a baseline model against gradient-boosted models (LightGBM / XGBoost) on unseen temporal splits, plus interactive ROI and sensitivity modeling.

Architecture & Tech Stack
Frontend
Framework: Next.js (App Router), TypeScript, Tailwind CSS

Visualisation & 3D: Recharts, Three.js (three, @types/three)

Backend & ML
API & Persistence: Python, FastAPI, SQLite / PostgreSQL

ML, NLP & Explainability: scikit-learn, LightGBM / XGBoost, IsolationForest, TF-IDF / domain text features, SHAP

Suggested Repository Layout
Plaintext
vidyutvigil/
├── README.md
├── backend/
│   ├── requirements.txt
│   ├── data/
│   ├── scripts/
│   │   └── seed_and_train.py
│   └── app/
│       ├── main.py
│       ├── db.py
│       ├── schemas.py
│       ├── api/
│       │   └── routes.py
│       ├── ml/
│       │   ├── schema_adapter.py
│       │   ├── physics_thermal.py
│       │   ├── nlp_notes.py
│       │   └── pipeline.py
│       └── services/
│           ├── optimizer.py
│           └── simulator.py
└── frontend/
    ├── package.json
    └── src/
        ├── types/
        ├── lib/
        ├── components/
        │   ├── three/
        │   ├── layout/
        │   └── dashboard/
        └── app/
            ├── page.tsx
            └── dashboard/
                ├── page.tsx
                ├── dispatch/
                ├── twin/
                ├── assets/[dtrId]/
                └── simulator/
Getting Started (Local Development)
1. Backend Setup
Bash
cd backend
python -m venv .venv
# Activate .venv (Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
python scripts/seed_and_train.py
uvicorn app.main:app --reload
2. Frontend Setup
Bash
cd frontend
npm install
npm run dev
Open the local Next.js URL printed in your terminal (typically http://localhost:3000) to explore the landing page and dashboard views.

Methodology & Responsible AI Guardrails
Leak-Free Temporal Splits: Train, validation, and unseen test sets are separated chronologically so future outcomes and post-repair logs never leak into historical predictions.

Probability Calibration: Model outputs are checked for calibration (e.g., Brier score and reliability alignment) alongside ranking metrics (PR-AUC, ROC-AUC, Precision@K).

Privacy & Human Oversight: Records are masked/anonymised for development and demo use, and final maintenance dispatch remains under human engineer review.
