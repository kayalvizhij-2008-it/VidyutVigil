"""Maintenance recommendation engine + constrained crew/spare-DTR dispatch solver.

EV = (p_fail_30d * risk_reduction * (C_failure + C_outage)) - C_action
Solves knapsack/priority optimisation subject to weekly crew-days and spare-DTR limits.
"""

from typing import List, Dict, Optional
from ..schemas import DTRRecord, DispatchRequest, WorkOrder, DispatchResponse


def _get(r: DTRRecord, key: str, default):
    return getattr(r, key, default) if getattr(r, key, None) is not None else default


# Playbook mapping: SHAP top drivers + NLP tags → concrete O&M actions
ACTION_PLAYBOOK = {
    ("oil_seepage",): "Oil Level / Bushing & Jumper Inspection",
    ("overheating",): "Oil Level / Bushing & Jumper Inspection",
    ("phase_unbalance",): "Load Balancing & Phase Redistribution",
    ("lt_fuse_blow",): "Load Balancing & Phase Redistribution",
    ("frequent_tripping",): "Load Balancing & Phase Redistribution",
    ("loose_jumper_bushing",): "Oil Level / Bushing & Jumper Inspection",
}

DEFAULT_ACTION = "Routine Watch"

# Cost estimates (₹, configurable in production)
ACTION_COST = {
    "Load Balancing & Phase Redistribution": 15000,
    "Oil Level / Bushing & Jumper Inspection": 45000,
    "Priority Pre-Peak DTR Swap": 250000,
    "Routine Watch": 2000,
}

# Risk reduction potential (%) per action type
ACTION_RISK_REDUCTION = {
    "Load Balancing & Phase Redistribution": 0.40,
    "Oil Level / Bushing & Jumper Inspection": 0.55,
    "Priority Pre-Peak DTR Swap": 0.90,
    "Routine Watch": 0.05,
}

# Crew-days required per action
ACTION_CREW_DAYS = {
    "Load Balancing & Phase Redistribution": 2,
    "Oil Level / Bushing & Jumper Inspection": 1,
    "Priority Pre-Peak DTR Swap": 5,
    "Routine Watch": 0,
}


def recommend_action(dtr: DTRRecord, shap_top_features: List[Dict] = None,
                     nlp_tags: List[str] = None) -> str:
    """Map risk tier + SHAP drivers + NLP tags to concrete field playbook."""
    p_fail = float(getattr(dtr, "risk_score_30d", 0) or 0) / 100.0
    nlp_tags = nlp_tags or []

    # Determine action via NLP tag matching first
    if nlp_tags:
        best_action = DEFAULT_ACTION
        for tag in nlp_tags:
            tag_norm = tag.lower().replace(" ", "_").replace("/", "_").replace("-", "_")
            for key_patterns, action in ACTION_PLAYBOOK.items():
                if tag_norm in key_patterns:
                    best_action = action
                    break
            if best_action != DEFAULT_ACTION:
                break
    else:
        best_action = DEFAULT_ACTION

    # Upgrade action based on risk tier
    if p_fail >= 0.70:
        best_action = "Priority Pre-Peak DTR Swap"
    elif p_fail >= 0.45:
        # keep NLP-derived action or upgrade to inspection
        if best_action == DEFAULT_ACTION:
            best_action = "Oil Level / Bushing & Jumper Inspection"

    return best_action


def compute_expected_net_value(dtr: DTRRecord, action: str,
                               c_failure: float = 500000, c_outage: float = 80000,
                               c_action: Optional[float] = None) -> float:
    """EV = (p_fail * risk_reduction * (C_failure + C_outage)) - C_action."""
    p_fail = float(getattr(dtr, "risk_score_30d", 0) or 0) / 100.0
    risk_reduction = ACTION_RISK_REDUCTION.get(action, 0.10)
    cost_action = c_action if c_action is not None else ACTION_COST.get(action, 10000)
    ev = (p_fail * risk_reduction * (c_failure + c_outage)) - cost_action
    return round(ev, 2)


def select_actions(dispatch_request: DispatchRequest,
                   c_failure: float = 500000, c_outage: float = 80000) -> DispatchResponse:
    """Constrained crew-days & spare-DTR dispatch optimisation.

    Simple greedy-by-EV within constraints (knapsack approximation).
    """
    weekly_crew_days = dispatch_request.weekly_crew_days
    spare_transformers = dispatch_request.spare_transformers
    dtrs = dispatch_request.dtrs

    # Build candidate actions for each DTR
    candidates = []
    for dtr in dtrs:
        nlp_tags = list(getattr(dtr, "nlp_tags", []) or [])
        if not nlp_tags and getattr(dtr, "maintenance_notes", None):
            _n = str(dtr.maintenance_notes).lower()
            if "oil" in _n or "seepage" in _n: nlp_tags.append("oil_seepage")
            if "overheat" in _n or "hot spot" in _n: nlp_tags.append("overheating")
            if "phase" in _n and "unbalance" in _n: nlp_tags.append("phase_unbalance")
            if "loose" in _n or "jumper" in _n or "bushing" in _n: nlp_tags.append("loose_jumper_bushing")
            if "fuse" in _n: nlp_tags.append("lt_fuse_blow")
            if "trip" in _n: nlp_tags.append("frequent_tripping")
            if "earth" in _n or "ground" in _n: nlp_tags.append("earthing_defect")
        shap_top = getattr(dtr, "shap_drivers", []) or []
        action = recommend_action(dtr, shap_top, nlp_tags)
        ev = compute_expected_net_value(dtr, action, c_failure, c_outage)
        crew_days = ACTION_CREW_DAYS.get(action, 2)
        uses_spare = action == "Priority Pre-Peak DTR Swap"
        candidates.append({
            "dtr_id": dtr.dtr_id,
            "action": action,
            "ev": ev,
            "crew_days": crew_days,
            "uses_spare": uses_spare,
            "priority": 0,
            "reason": f"Risk tier {getattr(dtr, 'risk_score_30d', 0)}%, action: {action}",
        })

    # Sort by EV descending
    candidates.sort(key=lambda c: c["ev"], reverse=True)

    # Greedy assignment within constraints
    remaining_crew_days = weekly_crew_days
    remaining_spare = spare_transformers
    assignments = []
    deferred = []

    for c in candidates:
        if c["crew_days"] > remaining_crew_days:
            deferred.append(c["dtr_id"])
            continue
        if c["uses_spare"] and remaining_spare <= 0:
            deferred.append(c["dtr_id"])
            continue
        remaining_crew_days -= c["crew_days"]
        if c["uses_spare"]:
            remaining_spare -= 1
        assignments.append(WorkOrder(
            dtr_id=c["dtr_id"],
            action=c["action"],
            priority=len(assignments) + 1,
            expected_net_value=c["ev"],
            status="pending",
            reason=c["reason"],
        ))

    return DispatchResponse(
        assignments=assignments,
        deferred=deferred,
        total_crew_days_used=weekly_crew_days - remaining_crew_days,
        total_actions=len(assignments),
    )


if __name__ == "__main__":
    print("optimizer module ready")
