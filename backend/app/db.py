"""SQLAlchemy database setup for VidyutVigil backend (SQLite default, PostgreSQL optional)."""

import os
from datetime import datetime
from sqlalchemy import create_engine, Column, String, Integer, Float, DateTime, Text, Index
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session

DATABASE_URL = os.getenv("VIDYUTVIGIL_DB_URL", "sqlite:///./data/vidyutvigil.db")

if DATABASE_URL.startswith("sqlite:///./"):
    _db_dir = os.path.dirname(os.path.abspath(DATABASE_URL.split("sqlite:///",1)[1]))
    os.makedirs(_db_dir, exist_ok=True)
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, echo=False)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class DTRMaster(Base):
    __tablename__ = "dtr_master"
    dtr_id = Column(String, primary_key=True)
    discom = Column(String, default="")
    division = Column(String, default="")
    circle = Column(String, default="")
    sub_division = Column(String, default="")
    feeder = Column(String, default="")
    capacity_kva = Column(Integer)
    age_years = Column(Integer)
    installation_date = Column(DateTime)
    last_inspection_date = Column(DateTime)
    feeder_load_kw = Column(Float)
    ambient_temp_c = Column(Float)
    oil_temp_c = Column(Float)
    past_fault_count = Column(Integer)
    last_fault_date = Column(DateTime)
    maintenance_notes = Column(Text)
    risk_score_30d = Column(Float)
    health_index = Column(Float)
    data_confidence = Column(String)
    latitude = Column(Float)
    longitude = Column(Float)
    target_30d_failure = Column(Integer)
    shap_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)


class DTRHistory(Base):
    __tablename__ = "dtr_history"
    id = Column(Integer, primary_key=True, autoincrement=True)
    dtr_id = Column(String)
    record_date = Column(DateTime)
    feeder_load_kw = Column(Float)
    ambient_temp_c = Column(Float)
    oil_temp_c = Column(Float)
    fault_count_delta = Column(Integer)
    notes_snapshot = Column(Text)
    __table_args__ = (
        Index("ix_dtr_history_dtr_id", "dtr_id"),
    )


class CostLedger(Base):
    __tablename__ = "cost_ledger"
    id = Column(Integer, primary_key=True, autoincrement=True)
    dtr_id = Column(String, index=True)
    predicted_avoided_cost = Column(Float, default=0.0)
    actual_repair_cost = Column(Float, default=0.0)
    closed_at = Column(DateTime, default=datetime.utcnow)
    note = Column(Text, default="")


class OutageEvent(Base):
    __tablename__ = "outage_events"
    id = Column(Integer, primary_key=True, autoincrement=True)
    feeder = Column(String, index=True)
    division = Column(String, default="")
    started_at = Column(DateTime, default=datetime.utcnow)
    status = Column(String, default="active")


class WorkOrderApproval(Base):
    __tablename__ = "work_order_approvals"
    id = Column(Integer, primary_key=True, autoincrement=True)
    dtr_id = Column(String, index=True)
    approved = Column(Integer, default=0)
    approved_by = Column(String, default="engineer")
    approved_at = Column(DateTime, default=datetime.utcnow)
    note = Column(Text, default="")


class AuditLog(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True, autoincrement=True)
    ts = Column(DateTime, default=datetime.utcnow)
    action = Column(String)
    entity = Column(String)
    detail = Column(Text, default="")


Base.metadata.create_all(engine)


def get_db():
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
