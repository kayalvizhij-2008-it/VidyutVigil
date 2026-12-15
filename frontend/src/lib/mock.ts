import type { DTRResponse } from "@/types/vidyut";

export const MOCK_DTRS: DTRResponse[] = [
  {
    dtr_id: "DTR-001", division: "TPCODL Central", circle: "Circle-A", sub_division: "Div-1", feeder: "Feeder-1",
    capacity_kva: 250, age_years: 12, feeder_load_kw: 275, ambient_temp_c: 35, oil_temp_c: 42, past_fault_count: 3,
    maintenance_notes: "oil leak observed, bushing inspection needed", risk_score_30d: 78, health_index: 72,
    data_confidence: "High", latitude: 20.8, longitude: 85.5,
    load_factor: 1.1, hot_spot_temp_c: 112, thermal_aging_factor: 4.2,
    data_confidence_badge: "High", observability: "Well-metered",
    failure_probability: 0.78, health_score: 72, anomaly_score: -0.32,
    nlp_tags: ["oil_seepage", "loose_jumper_bushing"],
    shap_drivers: [
      { feature: "high load factor (1.10 p.u.)", value: 0.85, magnitude: "high" },
      { feature: "fault history", value: 0.72, magnitude: "high" },
      { feature: "thermal stress", value: 0.65, magnitude: "medium" },
    ],
    recommended_actions: ["Oil Level / Bushing & Jumper Inspection"],
    recommendation: "Oil Level / Bushing & Jumper Inspection",
    expected_net_value: 245000, explanation: "High risk, oil leak", missing_fields: [],
  },
  {
    dtr_id: "DTR-002", division: "TPCODL Central", circle: "Circle-A", sub_division: "Div-1", feeder: "Feeder-2",
    capacity_kva: 200, age_years: 8, feeder_load_kw: 160, ambient_temp_c: 33, oil_temp_c: 38, past_fault_count: 2,
    maintenance_notes: "repeated tripping, phase unbalance", risk_score_30d: 52, health_index: 68,
    data_confidence: "Moderate", latitude: 21.1, longitude: 85.6,
    load_factor: 0.8, hot_spot_temp_c: 96, thermal_aging_factor: 1.3,
    data_confidence_badge: "Moderate", observability: "Partial metering",
    failure_probability: 0.52, health_score: 68, anomaly_score: -0.05,
    nlp_tags: ["phase_unbalance", "frequent_tripping"],
    shap_drivers: [
      { feature: "phase unbalance telemetry gap", value: 0.62, magnitude: "medium" },
      { feature: "fault history", value: 0.48, magnitude: "medium" },
    ],
    recommended_actions: ["Load Balancing & Phase Redistribution"],
    recommendation: "Load Balancing & Phase Redistribution",
    expected_net_value: 142000, explanation: "Phase unbalance", missing_fields: [],
  },
  {
    dtr_id: "DTR-005", division: "TPWODL Western", circle: "Circle-C", sub_division: "Div-3", feeder: "Feeder-9",
    capacity_kva: 100, age_years: 4, feeder_load_kw: 70, ambient_temp_c: 28, oil_temp_c: 25, past_fault_count: 0,
    maintenance_notes: "Excellent condition, regular maintenance", risk_score_30d: 22, health_index: 88,
    data_confidence: "High", latitude: 21.7, longitude: 85.5,
    load_factor: 0.7, hot_spot_temp_c: 82, thermal_aging_factor: 0.7,
    data_confidence_badge: "High", observability: "Well-metered",
    failure_probability: 0.22, health_score: 88, anomaly_score: 0.45,
    nlp_tags: ["no issues"],
    shap_drivers: [{ feature: "good condition signals", value: -0.3, magnitude: "low" }],
    recommended_actions: ["Routine Watch"], recommendation: null, expected_net_value: null,
    explanation: "Healthy", missing_fields: [],
  },
];

export const MOCK_METRICS = {
  pr_auc: 0.87, roc_auc: 0.93, precision_at_k: 0.72, recall_at_k: 0.58,
  brier_score: 0.18, psi: 0.08, n_train: 120, n_val: 40, n_test: 40,
  calibration_deciles: [
    { decile: 1, predicted: 0.08, actual: 0.07 },
    { decile: 5, predicted: 0.45, actual: 0.47 },
    { decile: 10, predicted: 0.88, actual: 0.86 },
  ],
};
