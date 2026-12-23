"""Pure-Python TOPSIS multi-criteria ranking (Phase-I scenario-level)."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from backend.models import Scenario, ScenarioTOPSISResult

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
TOPSIS_CONFIG_PATH = DATA_DIR / "topsis_config.json"


def load_topsis_config(path: Path = TOPSIS_CONFIG_PATH) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def compute_topsis(
    items: list[tuple[str, dict[str, float]]],
    criteria: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Compute classical TOPSIS ranking deterministically in pure Python.

    Handles single-item, zero-column, and identical-alternative edge cases
    without division-by-zero errors.
    """
    if not items:
        return []
    total_w = sum(float(c["weight"]) for c in criteria)
    if abs(total_w - 1.0) > 1e-6:
        raise ValueError(f"TOPSIS criterion weights must sum to 1.0, got {total_w:.6f}")

    keys = [c["key"] for c in criteria]
    weights = {c["key"]: float(c["weight"]) for c in criteria}
    directions = {c["key"]: c.get("direction", "benefit") for c in criteria}

    # Vector normalization denominator per column
    norms: dict[str, float] = {}
    for k in keys:
        denom = math.sqrt(sum(float(vals[k]) ** 2 for _, vals in items))
        norms[k] = denom

    normalized_rows: list[dict[str, float]] = []
    weighted_rows: list[dict[str, float]] = []
    for _, vals in items:
        n_row: dict[str, float] = {}
        w_row: dict[str, float] = {}
        for k in keys:
            r_val = (float(vals[k]) / norms[k]) if norms[k] > 1e-12 else 0.0
            n_row[k] = r_val
            w_row[k] = r_val * weights[k]
        normalized_rows.append(n_row)
        weighted_rows.append(w_row)

    # Ideal best (PIS) and ideal worst (NIS)
    pis: dict[str, float] = {}
    nis: dict[str, float] = {}
    for k in keys:
        col = [w[k] for w in weighted_rows]
        if directions[k] == "cost":
            pis[k] = min(col)
            nis[k] = max(col)
        else:
            pis[k] = max(col)
            nis[k] = min(col)

    raw_out: list[dict[str, Any]] = []
    for idx, (item_id, vals) in enumerate(items):
        w_row = weighted_rows[idx]
        d_pos = math.sqrt(sum((w_row[k] - pis[k]) ** 2 for k in keys))
        d_neg = math.sqrt(sum((w_row[k] - nis[k]) ** 2 for k in keys))
        denom = d_pos + d_neg
        if denom <= 1e-12:
            # Single item or completely identical weighted alternatives: neutral tie score.
            score = 0.5
        else:
            score = max(0.0, min(1.0, d_neg / denom))

        raw_out.append(
            {
                "id": item_id,
                "criterion_values": {k: round(float(vals[k]), 4) for k in keys},
                "normalized_values": {k: round(normalized_rows[idx][k], 6) for k in keys},
                "weighted_values": {k: round(w_row[k], 6) for k in keys},
                "distance_positive": round(d_pos, 6),
                "distance_negative": round(d_neg, 6),
                "closeness_score": round(score, 6),
            }
        )

    # Deterministic sort: highest closeness score first, then lexicographical ID
    ranked_order = sorted(raw_out, key=lambda r: (-r["closeness_score"], r["id"]))
    rank_map = {r["id"]: pos + 1 for pos, r in enumerate(ranked_order)}
    for r in raw_out:
        r["rank"] = rank_map[r["id"]]

    return sorted(raw_out, key=lambda r: r["rank"])


def rank_scenarios(
    scenarios: list[Scenario],
    weights_override: dict[str, float] | None = None,
) -> tuple[list[ScenarioTOPSISResult], dict[str, float]]:
    cfg = load_topsis_config()
    criteria = [dict(c) for c in cfg["criteria"]]
    if weights_override:
        for c in criteria:
            if c["key"] in weights_override:
                c["weight"] = float(weights_override[c["key"]])

    items = [
        (
            sc.scenario_id,
            {
                "risk": sc.risk,
                "complexity": sc.complexity,
                "time_criticality": sc.time_criticality,
                "training_value": sc.training_value,
            },
        )
        for sc in scenarios
    ]
    computed = compute_topsis(items, criteria)
    results = [
        ScenarioTOPSISResult(
            scenario_id=row["id"],
            criterion_values=row["criterion_values"],
            normalized_values=row["normalized_values"],
            weighted_values=row["weighted_values"],
            distance_positive=row["distance_positive"],
            distance_negative=row["distance_negative"],
            closeness_score=row["closeness_score"],
            rank=row["rank"],
        )
        for row in computed
    ]
    return results, {c["key"]: float(c["weight"]) for c in criteria}
