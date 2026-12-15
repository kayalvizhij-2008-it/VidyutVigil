"""What-If financial & sensitivity calculator for the VidyutVigil simulator."""

from typing import Dict, List
from ..schemas import WhatIfRequest, WhatIfResponse


def baseline_metrics() -> Dict[str, float]:
    """Baseline (sample) model outputs: illustrative values marked as sample."""
    return {
        "avoided_failures": 12,
        "avoided_cost": 6000000.0,
        "pilot_cost": 250000.0,
        "net_operational_savings": 5750000.0,
        "payback_months": 4.8,
        "pr_auc": 0.87,
        "roc_auc": 0.93,
    }


def simulate_what_if(req: WhatIfRequest, n_assets: int = 50) -> WhatIfResponse:
    """Simulate prevention effects under configurable assumptions.

    Model outputs (baseline risk distribution) are separated from user-editable
    financial assumptions (prevention rate, costs, pilot cost).
    """
    n_high_risk = int(n_assets * 0.6)  # assume 60% of assets are high-risk (illustrative)
    prevention_efficacy = req.prevention_rate  # fraction of high-risk assets preventable
    prevented = int(n_high_risk * prevention_efficacy)

    c_failure = req.failure_cost
    c_outage = req.outage_cost
    c_pilot = req.pilot_cost

    avoided_cost = prevented * (c_failure + c_outage)
    net_savings = avoided_cost - c_pilot

    # Simple payback: pilot cost / annual net savings → months
    if net_savings > 0:
        payback_months = round((c_pilot / max(net_savings, 1e-9)) * 12, 1)
    else:
        payback_months = None

    # Sensitivity: Conservative / Base / Upside
    sensitivity: Dict[str, List[float]] = {}
    scenarios = {
        "Conservative": (max(0.0, req.prevention_rate - 0.15), req.failure_cost, req.outage_cost, c_pilot),
        "Base": (req.prevention_rate, c_failure, c_outage, c_pilot),
        "Upside": (min(1.0, req.prevention_rate + 0.15), req.failure_cost, c_outage, c_pilot),
    }
    for name, (eff, f_cost, o_cost, p_cost) in scenarios.items():
        prev = int(n_high_risk * max(0.0, eff))
        avoided = prev * (f_cost + o_cost)
        net = avoided - p_cost
        sensitivity[name] = [float(prev), round(avoided, 2), round(net, 2)]

    baseline = baseline_metrics()

    return WhatIfResponse(
        avoided_failures=int(n_high_risk * max(0.0, req.prevention_rate)),
        avoided_cost=round(avoided_cost, 2),
        pilot_cost=c_pilot,
        net_operational_savings=round(net_savings, 2),
        payback_period_months=payback_months,
        sensitivity=sensitivity,
        baseline=baseline,
        model_outputs=baseline,
    )
