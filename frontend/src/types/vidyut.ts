export interface DTRRecord {
  dtr_id: string;
  division: string;
  circle: string;
  sub_division: string;
  feeder: string;
  capacity_kva: number | null;
  age_years: number | null;
  feeder_load_kw: number | null;
  ambient_temp_c: number | null;
  oil_temp_c: number | null;
  past_fault_count: number | null;
  maintenance_notes: string | null;
  risk_score_30d: number | null;
  health_index: number | null;
  data_confidence: string | null;
  latitude: number | null;
  longitude: number | null;
  notes?: string | null;
}

export interface ShapDriver {
  feature: string;
  value: number;
  magnitude: "low" | "medium" | "high";
}

export interface DTRResponse extends DTRRecord {
  load_factor: number | null;
  hot_spot_temp_c: number | null;
  thermal_aging_factor: number | null;
  data_confidence_badge: string;
  observability: string;
  failure_probability: number;
  health_score: number;
  anomaly_score: number;
  nlp_tags: string[];
  shap_drivers: ShapDriver[];
  recommended_actions: string[];
  recommendation: string | null;
  expected_net_value: number | null;
  explanation: string | null;
  missing_fields: string[];
  decayed_confidence?: number | null;
  days_since_last_reading?: number | null;
  reinspect_by_date?: string | null;
}

export interface ScoreBatchRequest {
  records: DTRRecord[];
}

export interface BatchScoreResponse {
  results: DTRResponse[];
}

export interface DispatchRequest {
  dtrs: DTRRecord[];
  weekly_crew_days: number;
  spare_transformers: number;
}

export interface WorkOrder {
  dtr_id: string;
  action: string;
  priority: number;
  expected_net_value: number;
  status: string;
  reason: string;
}

export interface DispatchResponse {
  assignments: WorkOrder[];
  deferred: string[];
  total_crew_days_used: number;
  total_actions: number;
  crew_routes?: Array<{ crew: string; stops: Array<{ dtr_id: string; order: number; travel_minutes: number; cumulative_km: number }>; total_route_km: number; estimated_shift_hours: number }>;
  total_route_km?: number;
  estimated_shift_hours?: number;
}

export interface WhatIfRequest {
  prevention_rate: number;
  failure_cost: number;
  outage_cost: number;
  pilot_cost: number;
  weekly_crew_days: number;
  spare_transformers: number;
  horizon_years: number;
}

export interface WhatIfResponse {
  avoided_failures: number;
  avoided_cost: number;
  pilot_cost: number;
  net_operational_savings: number;
  payback_period_months: number | null;
  sensitivity: Record<string, number[]>;
  baseline: Record<string, number>;
  model_outputs: Record<string, unknown>;
}

export interface DTRHistoryEntry {
  id: number;
  dtr_id: string;
  record_date: string | null;
  feeder_load_kw: number | null;
  ambient_temp_c: number | null;
  oil_temp_c: number | null;
  fault_count_delta: number | null;
  notes_snapshot: string | null;
}

export interface WorkOrderApproval {
  dtr_id: string;
  approved: boolean;
  approved_by: string;
  approved_at: string | null;
  note: string;
}

export interface AuditLogEntry {
  id: number;
  ts: string | null;
  action: string;
  entity: string;
  detail: string;
}

export interface TwinMatch {
  dtr_id: string;
  similarity: number;
  recommended_action: string;
  outcome: string;
}

export interface AlertFatigueResponse {
  raw_alert_count: number;
  deduplicated_count: number;
  suppressed_count: number;
  groups: Array<{ feeder: string; count: number; window_hours: number; dtr_ids: string[] }>;
}

export interface SLADivision {
  division: string;
  mttr_hours: number;
  mtti_hours: number;
  compliance_pct: number;
  breaches: number;
}

export interface GovernanceCards {
  model_card: Record<string, unknown>;
  data_card: Record<string, unknown>;
}

export interface CostLedgerEntry {
  id: number;
  dtr_id: string;
  predicted_avoided_cost: number;
  actual_repair_cost: number;
  closed_at: string | null;
  note: string;
}

export interface CheckinResponse {
  dtr_id: string;
  status: string;
  ts: string | null;
  note: string;
}

export interface ShadowComparison {
  champion: string;
  shadow: string;
  disagreement_count: number;
  topk_rank_flips: number;
  mean_delta: number;
  rows: Array<{ dtr_id: string; champion: number; shadow: number; delta: number }>;
}

export interface ModelMetrics {
  pr_auc: number;
  roc_auc: number;
  precision_at_k: number;
  recall_at_k: number;
  brier_score: number;
  psi: number;
  n_train: number;
  n_val: number;
  n_test: number;
  calibration_deciles: Array<{ decile: number; predicted: number; actual: number }>;
  /** Real per-feature PSI from the backend journal when trained on live data. */
  feature_psis?: Record<string, number>;
  /** Real baseline (LogReg) unseen-test metrics when present. */
  baseline?: { pr_auc?: number; roc_auc?: number; precision_at_k?: number; recall_at_k?: number; brier_score?: number };
}
