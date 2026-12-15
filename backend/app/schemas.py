"""Strict Pydantic request/response contracts for the VidyutVigil API."""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime


# ── DTR schema ──
class DTRRecord(BaseModel):
    dtr_id: str
    division: str = ""
    circle: str = ""
    sub_division: str = ""
    feeder: str = ""
    capacity_kva: Optional[float] = None
    age_years: Optional[float] = None
    installation_date: Optional[datetime] = None
    last_inspection_date: Optional[datetime] = None
    feeder_load_kw: Optional[float] = None
    ambient_temp_c: Optional[float] = None
    oil_temp_c: Optional[float] = None
    past_fault_count: Optional[int] = None
    last_fault_date: Optional[datetime] = None
    maintenance_notes: Optional[str] = None
    risk_score_30d: Optional[float] = None
    health_index: Optional[float] = None
    data_confidence: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    target_30d_failure: Optional[int] = None
    notes: Optional[str] = None


class DTRResponse(DTRRecord):
    load_factor: Optional[float] = None
    hot_spot_temp_c: Optional[float] = None
    thermal_aging_factor: Optional[float] = None
    data_confidence_badge: Optional[str] = "Unknown"
    observability: str = "unknown"
    failure_probability: float = 0.0
    health_score: int = 50
    anomaly_score: float = 0.0
    nlp_tags: List[str] = []
    shap_drivers: List[Dict[str, Any]] = []
    recommended_actions: List[str] = []
    recommendation: Optional[str] = None
    expected_net_value: Optional[float] = None
    explanation: Optional[str] = None
    missing_fields: List[str] = []
    decayed_confidence: Optional[float] = None
    days_since_last_reading: Optional[int] = None
    reinspect_by_date: Optional[str] = None


# ── Scoring ──
class ScoreBatchRequest(BaseModel):
    records: List[DTRRecord]


class BatchScoreResponse(BaseModel):
    results: List[DTRResponse]


# ── Dispatch optimization ──
class DispatchRequest(BaseModel):
    dtrs: List[DTRRecord]
    weekly_crew_days: int = 40
    spare_transformers: int = 2


class WorkOrder(BaseModel):
    dtr_id: str
    action: str
    priority: int
    expected_net_value: float
    status: str = "pending"
    reason: str = ""


class RouteStop(BaseModel):
    dtr_id: str
    order: int
    travel_minutes: float = 0.0
    cumulative_km: float = 0.0

class CrewRoute(BaseModel):
    crew: str
    stops: List[RouteStop] = []
    total_route_km: float = 0.0
    estimated_shift_hours: float = 0.0

class DispatchResponse(BaseModel):
    assignments: List[WorkOrder]
    deferred: List[str]
    total_crew_days_used: int
    total_actions: int
    crew_routes: List[CrewRoute] = []
    total_route_km: float = 0.0
    estimated_shift_hours: float = 0.0


# ── What-if simulator ──
class WhatIfRequest(BaseModel):
    prevention_rate: float = 0.5
    failure_cost: float = 500000.0
    outage_cost: float = 80000.0
    pilot_cost: float = 250000.0
    weekly_crew_days: int = 40
    spare_transformers: int = 2
    horizon_years: float = 1.0


class WhatIfResponse(BaseModel):
    avoided_failures: int
    avoided_cost: float
    pilot_cost: float
    net_operational_savings: float
    payback_period_months: Optional[float]
    sensitivity: Dict[str, List[float]]
    baseline: Dict[str, float]
    model_outputs: Dict[str, Any]


# ── Model metrics ──
class ModelMetricsResponse(BaseModel):
    pr_auc: float
    roc_auc: float
    precision_at_k: float
    recall_at_k: float
    brier_score: float
    psi: float
    n_train: int
    n_val: int
    n_test: int
    calibration_deciles: List[Dict[str, float]]
    feature_psis: Dict[str, float] = {}
    baseline: Dict[str, float] = {}


# ── Health ──
class WorkOrderApprovalResponse(BaseModel):
    dtr_id: str
    approved: bool = False
    approved_by: str = "engineer"
    approved_at: Optional[datetime] = None
    note: str = ""


class WorkOrderApprovalRequest(BaseModel):
    dtr_id: str
    approved: bool
    approved_by: str = "engineer"
    note: str = ""


class AuditLogEntry(BaseModel):
    id: int
    ts: Optional[datetime] = None
    action: str
    entity: str
    detail: str = ""


class DTRHistoryEntry(BaseModel):
    id: int
    dtr_id: str
    record_date: Optional[datetime] = None
    feeder_load_kw: Optional[float] = None
    ambient_temp_c: Optional[float] = None
    oil_temp_c: Optional[float] = None
    fault_count_delta: Optional[int] = None
    notes_snapshot: Optional[str] = None


class TelemetryReadingRequest(BaseModel):
    dtr_id: str
    feeder_load_kw: Optional[float] = None
    ambient_temp_c: Optional[float] = None
    oil_temp_c: Optional[float] = None
    maintenance_notes: Optional[str] = None
    past_fault_count: Optional[int] = None


class CostLedgerEntry(BaseModel):
    id: int
    dtr_id: str
    predicted_avoided_cost: float = 0.0
    actual_repair_cost: float = 0.0
    closed_at: Optional[datetime] = None
    note: str = ""

class CloseWorkOrderRequest(BaseModel):
    dtr_id: str
    actual_repair_cost: float
    note: str = ""

class OutageEvent(BaseModel):
    id: Optional[int] = None
    feeder: str
    division: str = ""
    started_at: Optional[datetime] = None
    status: str = "active"
    affected_dtrs: List[str] = []

class OutageSimulateRequest(BaseModel):
    feeder: str
    division: str = ""

class AlertGroup(BaseModel):
    feeder: str
    count: int
    window_hours: int
    dtr_ids: List[str] = []

class AlertFatigueResponse(BaseModel):
    raw_alert_count: int
    deduplicated_count: int
    suppressed_count: int
    groups: List[AlertGroup] = []

class TwinMatch(BaseModel):
    dtr_id: str
    similarity: float
    recommended_action: str = ""
    outcome: str = ""

class SLADivision(BaseModel):
    division: str
    mttr_hours: float = 0.0
    mtti_hours: float = 0.0
    compliance_pct: float = 0.0
    breaches: int = 0

class GovernanceCards(BaseModel):
    model_card: Dict[str, Any] = {}
    data_card: Dict[str, Any] = {}

class ShadowComparison(BaseModel):
    champion: str = "LightGBM"
    shadow: str = "XGBoost"
    disagreement_count: int = 0
    topk_rank_flips: int = 0
    mean_delta: float = 0.0
    rows: List[Dict[str, Any]] = []

class SyntheticRequest(BaseModel):
    n_dtrs: int = 50
    failure_rate: float = 0.15
    sparsity_pct: float = 0.2
    seed: int = 42

class CheckinRequest(BaseModel):
    dtr_id: str
    status: str
    note: str = ""
    photo_url: str = ""

class CheckinResponse(BaseModel):
    dtr_id: str
    status: str
    ts: Optional[datetime] = None
    note: str = ""

class HealthResponse(BaseModel):
    status: str = "ok"
    version: str = "1.0.0"
    model: Dict[str, str]
