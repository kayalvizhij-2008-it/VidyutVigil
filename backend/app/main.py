"""VidyutVigil FastAPI application entrypoint.

Predict. Prioritise. Prevent. — Odisha Energy Innovation Challenge & Hackathon 2027 (Problem 4).

Run from the `backend/` directory:
    uvicorn app.main:app --reload --port 8000
"""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router as api_router
from .db import Base, engine

app = FastAPI(
    title="VidyutVigil API",
    description=(
        "Predictive maintenance for distribution transformers (DTRs) for Odisha DISCOMs "
        "(TPCODL, TPWODL, TPNODL, TPSODL). 30-day failure-risk scoring, TreeSHAP "
        "explainability, technician-note NLP, constrained crew/spare dispatch "
        "optimisation, and a What-If ROI simulator. Sample dataset: clearly labelled "
        "synthetic/sample data until a real DISCOM CSV is dropped in via the schema adapter."
    ),
    version="1.0.0",
)

_origins = os.getenv("VIDYUTVIGIL_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


def _seed_if_empty() -> None:
    """Auto-seed SQLite from backend/data/sample_odisha_dtrs.csv when empty
    (spec: SQLite default DB with automatic seeding). Never fails boot."""
    try:
        from .db import SessionLocal, DTRMaster

        db = SessionLocal()
        try:
            if db.query(DTRMaster).count() > 0:
                return
            import csv as _csv
            from datetime import datetime as _dt

            csv_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "sample_odisha_dtrs.csv")
            if not os.path.exists(csv_path):
                return

            def _dt_parse(v):
                try:
                    return _dt.fromisoformat(str(v)[:10]) if v else None
                except Exception:
                    return None

            def _f(v):
                try:
                    return float(v) if v not in (None, "") else None
                except Exception:
                    return None

            def _i(v):
                try:
                    return int(float(v)) if v not in (None, "") else None
                except Exception:
                    return None

            with open(csv_path, newline="", encoding="utf-8") as fh:
                for row in _csv.DictReader(fh):
                    if not row.get("dtr_id"):
                        continue
                    db.add(DTRMaster(
                        dtr_id=row["dtr_id"], discom=row.get("discom", "") or "",
                        division=row.get("division", "") or "", circle=row.get("circle", "") or "",
                        sub_division=row.get("sub_division", "") or "", feeder=row.get("feeder", "") or "",
                        capacity_kva=_i(row.get("capacity_kva")), age_years=_i(row.get("age_years")),
                        installation_date=_dt_parse(row.get("installation_date")),
                        last_inspection_date=_dt_parse(row.get("last_inspection_date")),
                        feeder_load_kw=_f(row.get("feeder_load_kw")), ambient_temp_c=_f(row.get("ambient_temp_c")),
                        oil_temp_c=_f(row.get("oil_temp_c")), past_fault_count=_i(row.get("past_fault_count")),
                        last_fault_date=_dt_parse(row.get("last_fault_date")),
                        maintenance_notes=row.get("maintenance_notes", "") or "",
                        risk_score_30d=_f(row.get("risk_score_30d")), health_index=_f(row.get("health_index")),
                        data_confidence=row.get("data_confidence", "") or "",
                        latitude=_f(row.get("latitude")), longitude=_f(row.get("longitude")),
                        target_30d_failure=_i(row.get("target_30d_failure")),
                    ))
            db.commit()
        finally:
            db.close()
    except Exception:
        pass  # seeding is best-effort; API still serves (frontend falls back to sample data)


@app.on_event("startup")
def _startup() -> None:
    Base.metadata.create_all(bind=engine)
    _seed_if_empty()


@app.get("/")
def root():
    return {
        "name": "VidyutVigil",
        "tagline": "Predict. Prioritise. Prevent.",
        "docs": "/docs",
        "health": "/api/v1/health",
    }
