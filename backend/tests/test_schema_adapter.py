import pandas as pd
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.ml.schema_adapter import map_columns, compute_data_confidence, parse_dataframe


def test_alias_mapping():
    df = pd.DataFrame({"transformer_id": ["A1"], "rating_kva": [100], "load_kw": [80],
                       "ambient_temperature": [30], "fault_count": [2],
                       "technician_notes": ["oil seepage"], "circle": ["C1"], "feeder": ["F1"]})
    m = map_columns(df)
    assert m["dtr_id"] == "transformer_id"
    assert m["capacity_kva"] == "rating_kva"
    assert m["feeder_load_kw"] == "load_kw"
    assert m["ambient_temp_c"] == "ambient_temperature"
    assert m["past_fault_count"] == "fault_count"
    assert m["maintenance_notes"] == "technician_notes"


def test_missingness_confidence():
    df = pd.DataFrame({"dtr_id": ["A1", "A2"], "capacity_kva": [100, 100],
                       "feeder_load_kw": [80, None], "ambient_temp_c": [30, None],
                       "oil_temp_c": [40, None], "maintenance_notes": ["ok", None],
                       "past_fault_count": [1, 0], "feeder": ["F1", "F2"]})
    m = map_columns(df)
    conf = compute_data_confidence(df, m)
    assert conf[0] == "High"
    assert conf[1] in ("Moderate", "Sparse")


def test_parse_dataframe():
    df = pd.DataFrame({"dtr_id": ["A1"], "capacity_kva": [100], "feeder": ["F1"]})
    out = parse_dataframe(df)
    assert out["meta"]["n_records"] == 1
    assert "records" in out
