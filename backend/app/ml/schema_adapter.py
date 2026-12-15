"""Schema-adaptive data ingestion: column mapping, missingness flags, observability scoring."""

import re
from typing import Dict, List, Optional

# Canonical column mapping (flexible aliases)
COLUMN_ALIASES = {
    "dtr_id": ["dtr_id", "id", "transformer_id", "dtr", "asset_id"],
    "division": ["division", "discom_division", "area"],
    "circle": ["circle"],
    "sub_division": ["sub_division"],
    "discom": ["discom", "utility", "licensee"],
    "feeder": ["feeder", "feeder_id", "substation"],
    "capacity_kva": ["capacity_kva", "capacity", "rating_kva", "kva", "rating"],
    "age_years": ["age_years", "age", "years_old", "installation_year"],
    "feeder_load_kw": ["feeder_load_kw", "load_kw", "load", "load_kva"],
    "ambient_temp_c": ["ambient_temp_c", "ambient_temp", "ambient_temperature"],
    "oil_temp_c": ["oil_temp_c", "oil_temperature", "oil_temp"],
    "past_fault_count": ["past_fault_count", "fault_count", "n_faults", "num_faults"],
    "maintenance_notes": ["maintenance_notes", "notes", "remarks", "technician_notes", "text"],
    "risk_score_30d": ["risk_score_30d", "risk", "failure_risk", "risk_probability"],
    "health_index": ["health_index", "health", "health_score"],
    "data_confidence": ["data_confidence", "confidence", "observability"],
    "target_30d_failure": ["target_30d_failure", "target", "label", "y"],
}

# Required canonical fields and their type
CANONICAL_COLUMNS = {
    "dtr_id": str,
    "feeder": str,
    "capacity_kva": float,
    "age_years": float,
    "feeder_load_kw": float,
    "ambient_temp_c": float,
    "past_fault_count": int,
    "maintenance_notes": str,
}


def map_columns(df) -> Dict[str, str]:
    """Map DataFrame columns to canonical names. Returns {canonical: actual_column}."""
    mapping = {}
    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in df.columns:
                mapping[canonical] = alias
                break
    return mapping


def detect_missingness(df, mapping: Dict[str, str]) -> Dict[str, List[str]]:
    """Return which canonical fields are missing (None or NaN) for each row index."""
    missing = {}
    for idx, row in df.iterrows():
        miss = []
        for canonical in CANONICAL_COLUMNS:
            col = mapping.get(canonical)
            if col is None:
                continue
            val = row[col] if col is not None else None
            try:
                if val is None or (isinstance(val, float) and pd_isna(val)):
                    miss.append(canonical)
            except Exception:
                miss.append(canonical)
        missing[idx] = miss
    return missing


def pd_isna(val):
    import pandas as pd
    return pd.isna(val)


def compute_observability(missing_count: int, n_required: int) -> str:
    """High / Moderate / Sparse confidence badge from missingness."""
    if missing_count == 0 and n_required >= 8:
        return "High"
    if missing_count <= n_required * 0.4:
        return "Moderate"
    return "Sparse"


def compute_data_confidence(df, mapping: Dict[str, str]) -> Dict[int, str]:
    """Per-row data confidence badge based on presence of load, ambient, oil temp, notes."""
    conf = {}
    for idx, row in df.iterrows():
        has_load = mapping.get("feeder_load_kw") is not None and not pd_isna(row[mapping["feeder_load_kw"]]) if "feeder_load_kw" in mapping else False
        has_amb = mapping.get("ambient_temp_c") is not None and not pd_isna(row[mapping["ambient_temp_c"]]) if "ambient_temp_c" in mapping else False
        has_oil = mapping.get("oil_temp_c") is not None and not pd_isna(row[mapping["oil_temp_c"]]) if "oil_temp_c" in mapping else False
        has_notes = mapping.get("maintenance_notes") is not None and not pd_isna(row[mapping["maintenance_notes"]]) if "maintenance_notes" in mapping else False
        n = sum([bool(x) for x in [has_load, has_amb, has_oil, has_notes]])
        conf[idx] = "High" if n >= 4 else ("Moderate" if n >= 2 else "Sparse")
    return conf


def parse_dataframe(df) -> Dict:
    """Parse a raw DataFrame/CSV into normalized records with observability info.

    Returns {"records": [...], "meta": {...}}.
    """
    import pandas as pd
    mapping = map_columns(df)
    missing = detect_missingness(df, mapping)
    conf = compute_data_confidence(df, mapping)

    records = []
    for idx, row in df.iterrows():
        dtr_id = row[mapping["dtr_id"]] if "dtr_id" in mapping else f"DTR-{idx}"
        rec = {
            "dtr_id": dtr_id,
            "division": row[mapping["division"]] if "division" in mapping else "Unknown",
            "circle": row[mapping["circle"]] if "circle" in mapping else "Unknown",
            "feeder": row[mapping["feeder"]] if "feeder" in mapping else "Unknown",
            "capacity_kva": row[mapping["capacity_kva"]] if "capacity_kva" in mapping else None,
            "age_years": row[mapping["age_years"]] if "age_years" in mapping else None,
            "feeder_load_kw": row[mapping["feeder_load_kw"]] if "feeder_load_kw" in mapping else None,
            "ambient_temp_c": row[mapping["ambient_temp_c"]] if "ambient_temp_c" in mapping else None,
            "oil_temp_c": row[mapping["oil_temp_c"]] if "oil_temp_c" in mapping else None,
            "past_fault_count": row[mapping["past_fault_count"]] if "past_fault_count" in mapping else 0,
            "maintenance_notes": row[mapping["maintenance_notes"]] if "maintenance_notes" in mapping else None,
        }
        records.append({
            "dtr_id": dtr_id,
            "attributes": rec,
            "missing_fields": missing.get(idx, []),
            "data_confidence": conf.get(idx, "Sparse"),
        })
    meta = {
        "n_records": len(records),
        "n_columns": len(df.columns),
        "column_mapping": mapping,
    }
    return {"records": records, "meta": meta}
