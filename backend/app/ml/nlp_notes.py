"""Technician maintenance-note NLP engine.

Extracts structured fault/condition indicators from free-text remarks using
domain patterns + leak-free TfidfVectorizer features (fitted strictly on
training splits to avoid data leakage).
"""

import re
from typing import Dict, List, Set, Optional

# Domain fault-pattern tagger (case-insensitive)
FAULT_PATTERNS = {
    "oil_seepage": [
        r"\boil\s+seepage\b",
        r"\blow\s+oil\b",
        r"\boil\s+level\b",
        r"\boil\s+loss\b",
        r"\blubricant\s+low\b",
    ],
    "overheating": [
        r"\boverheat\b",
        r"\bhot\s+spot\b",
        r"\bhot-spot\b",
        r"\boiling\b",
        r"\btemp.*exceed\b",
        r"\bthermal\b",
    ],
    "phase_unbalance": [
        r"\bunbalance\b",
        r"\bphase\s+unbalance\b",
        r"\bphase\s+imbalance\b",
        r"\bvoltage\s+unbalance\b",
        r"\blopsided\b",
    ],
    "loose_jumper_bushing": [
        r"\bloose\b",
        r"\bljumper\b",
        r"\bjumper\b",
        r"\bbushing\b",
        r"\btap\s+changer\b",
        r"\bconnection\s+loose\b",
    ],
    "lt_fuse_blow": [
        r"\blt\s+fuse\b",
        r"\bfuse\s+blow\b",
        r"\bfuse\s+trip\b",
        r"\bfuse\b",
        r"\bblow\b",
    ],
    "frequent_tripping": [
        r"\btrip\b",
        r"\breclose\b",
        r"\breclosing\b",
        r"\bmanual\s+reclose\b",
        r"\brepeated\s+tripping\b",
    ],
    "earthing_defect": [
        r"\bearthing\b",
        r"\bground\s+fault\b",
        r"\bground\b",
        r"\bearth\b",
        r"\bgrounding\b",
    ],
}


def _extract_tags(notes: str) -> List[str]:
    """Return sorted list of matched fault tag names from notes text."""
    if not notes or not isinstance(notes, str):
        return []
    notes_lower = notes.lower()
    matched = []
    for tag, patterns in FAULT_PATTERNS.items():
        for pat in patterns:
            if re.search(pat, notes_lower):
                matched.append(tag)
                break  # one pattern match per tag enough
    # Deduplicate while preserving order
    seen: Set[str] = set()
    uniq = []
    for t in sorted(matched):
        if t not in seen:
            seen.add(t)
            uniq.append(t)
    return uniq


def tag_notes_batch(notes_series, tags_only: bool = True) -> List[List[str]]:
    """Extract tags from a series of note strings. For large batches."""
    results = []
    for notes in notes_series:
        results.append(_extract_tags(notes) if notes else [])
    if tags_only:
        return results
    return results


def nlp_feature_matrix(
    notes_series,
    vocabulary: Optional[Dict[str, int]] = None,
    max_features: int = 500,
    fit: bool = True,
) -> Dict:
    """Leak-free TF-IDF feature matrix from notes.

    Crucially, fit is controlled by caller; do NOT fit on full dataset before train/val/test
    split. Always fit on training split only, then transform val/test.
    """
    from sklearn.feature_extraction.text import TfidfVectorizer
    import numpy as np

    corpus = notes_series.fillna("").values.tolist()
    v = TfidfVectorizer(
        vocabulary=vocabulary,
        ngram_range=(1, 2),
        lowercase=True,
        stop_words="english",
        max_features=max_features,
    )

    if fit:
        tfidf = v.fit_transform(corpus)
    else:
        tfidf = v.transform(corpus)

    feature_names = v.get_feature_names_out()
    return {
        "tfidf_matrix": tfidf,
        "feature_names": feature_names,
        "vocabulary": v.vocabulary_,
        "idf": dict(zip(feature_names, v.idf_)),
    }


def extract_nlp_metadata(notes_series) -> Dict[int, List[str]]:
    """Per-row NLP metadata: tags, presence scores, and leakage guard notes."""
    results = {}
    for idx, notes in enumerate(notes_series):
        tags = _extract_tags(notes) if notes else []
        # Signal density: how many relevant fault signals present
        n_unique = len(set(tags))
        results[idx] = {
            "tags": tags,
            "signal_density": n_unique / max(1, len(FAULT_PATTERNS)),
            "notes": notes,
        }
    return results
