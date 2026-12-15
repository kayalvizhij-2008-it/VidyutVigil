"""IEC 60076-7 / IEEE C57.91 physics-informed thermal aging engine for DTRs.

Core equations implemented:
- Hot-spot temperature rise: theta_h = theta_a + dtheta_or * K^y + H_gr * K^y_w
- Relative aging acceleration (mineral oil / kraft paper): V = 2^((theta_h - 98) / 6)
- Equivalent aging / thermal stress index over a period.
"""

from typing import Optional


# Standard constants (ONAN, distribution transformer defaults)
DELTA_THETA_OR = 23.0    # top-oil rise at rated load, K (adjustable per asset class)
Y_EXP = 0.9              # oil exponent
H_GR = 23.0              # winding gradient at rated load, K (hot-spot to top-oil)
Y_W = 0.8                # winding exponent
THETA_REF = 98.0         # reference hot-spot temp for V=1 (IEC 60076-7, kraft/mineral oil)
AGING_HALVING_C = 6.0    # halving interval for insulation life


def hot_spot_temperature(
    load_factor_k: float,
    ambient_c: float,
    delta_theta_or: float = DELTA_THETA_OR,
    y: float = Y_EXP,
    h_gr: float = H_GR,
    y_w: float = Y_W,
) -> float:
    """Steady-state winding hot-spot temperature proxy (deg C).

    theta_h = theta_a + delta_theta_or * K^y + H_gr * K^y_w
    """
    k = max(0.0, min(2.0, load_factor_k))
    oil_rise = delta_theta_or * (k ** y)
    winding_rise = h_gr * (k ** y_w)
    return ambient_c + oil_rise + winding_rise


def relative_aging_acceleration(theta_h_c: float) -> float:
    """Relative aging acceleration factor V (V=1 at 98 deg C hot-spot)."""
    return 2.0 ** ((theta_h_c - THETA_REF) / AGING_HALVING_C)


def equivalent_aging_hours(theta_h_series) -> float:
    """Equivalent aging hours = sum(V_i * dt). Series of daily hot-spot temps, dt=1 day."""
    total = 0.0
    for th in theta_h_series:
        total += relative_aging_acceleration(float(th)) * 24.0
    return total


def thermal_stress_index(load_factor_k: float, ambient_c: float, peak: bool = False) -> float:
    """Normalized thermal stress index 0-100 from hot-spot excess above 98 deg C."""
    th = hot_spot_temperature(load_factor_k, ambient_c)
    v = relative_aging_acceleration(th)
    # Map V to 0-100: V=1 -> ~12, V=8 (th=116) -> high
    import math
    idx = 100.0 * (math.log2(max(v, 1e-6)) / math.log2(64.0))
    return max(0.0, min(100.0, idx + (10 if peak else 0)))


def remaining_life_estimate(
    age_years: float,
    thermal_stress_history_avg: float,
    design_life_years: float = 25.0,
) -> float:
    """Simplified remaining-life proxy. Exact hot-spot values require load/thermal telemetry."""
    if thermal_stress_history_avg <= 0:
        return max(0.0, design_life_years - age_years)
    # Higher stress -> compressed life
    effective_age = age_years * max(1.0, thermal_stress_history_avg / 25.0)
    return max(0.0, design_life_years - effective_age)


def compute_thermal_profile(record: dict) -> dict:
    """Full thermal profile from a DTR record dict with load/ambient data."""
    load_kw = record.get("feeder_load_kw")
    capacity = record.get("capacity_kva")
    ambient = record.get("ambient_temp_c")

    if load_kw is None or capacity is None or ambient is None or capacity <= 0:
        return {
            "hot_spot_temp_c": None,
            "aging_acceleration": None,
            "thermal_stress_index": None,
            "load_factor": None,
            "imputed": True,
            "note": "Hot-spot values require load/thermal columns; using priors when absent.",
        }

    k = float(load_kw) / float(capacity)
    th = hot_spot_temperature(k, ambient)
    v = relative_aging_acceleration(th)
    tsi = thermal_stress_index(k, ambient)

    return {
        "hot_spot_temp_c": round(th, 1),
        "aging_acceleration": round(v, 2),
        "thermal_stress_index": round(tsi, 1),
        "load_factor": round(k, 3),
        "imputed": False,
        "note": "Computed via IEC 60076-7 steady-state hot-spot proxy.",
    }
