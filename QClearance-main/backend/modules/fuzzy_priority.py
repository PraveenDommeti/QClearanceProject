"""Reusable pure-Python Mamdani fuzzy inference engine (Phase-I scenario-level)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from backend.models import Scenario, ScenarioFuzzyResult, TriggeredRule

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
FUZZY_CONFIG_PATH = DATA_DIR / "fuzzy_config.json"


def trapmf(x: float, params: list[float]) -> float:
    """Trapezoidal (or triangular when b == c) membership function."""
    a, b, c, d = params
    if x < a or x > d:
        return 0.0
    if b <= x <= c:
        return 1.0
    if a <= x < b:
        return 1.0 if b == a else (x - a) / (b - a)
    if c < x <= d:
        return 1.0 if d == c else (d - x) / (d - c)
    return 0.0


def load_fuzzy_config(path: Path = FUZZY_CONFIG_PATH) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def evaluate_mamdani(
    values: dict[str, float],
    config: dict[str, Any],
) -> tuple[dict[str, dict[str, float]], list[dict[str, Any]], float, str]:
    """Generic Mamdani inference over configured trapezoidal MFs and rules."""
    mf_defs: dict[str, list[float]] = config["memberships"]
    out_defs: dict[str, list[float]] = config["outputs"]
    thresholds: dict[str, float] = config["label_thresholds"]
    sample_count = int(config.get("sample_count", 101))
    inputs: list[str] = list(config["inputs"])

    memberships: dict[str, dict[str, float]] = {}
    for inp in inputs:
        x = max(0.0, min(10.0, float(values[inp])))
        memberships[inp] = {
            label: round(trapmf(x, params), 4) for label, params in mf_defs.items()
        }

    triggered: list[dict[str, Any]] = []
    for rule in config["rules"]:
        strength = min(
            memberships[inp][label] for inp, label in rule["antecedents"].items()
        )
        if strength > 1e-6:
            triggered.append(
                {
                    "rule_id": rule["rule_id"],
                    "consequent": rule["consequent"],
                    "firing_strength": round(strength, 4),
                    "antecedents": dict(rule["antecedents"]),
                    "description": rule.get("description", ""),
                }
            )

    if not triggered:
        # Neutral midpoint fallback when no rule fires (should not happen with dense rules).
        score = 5.0
    else:
        step = 10.0 / max(1, sample_count - 1)
        numerator = 0.0
        denominator = 0.0
        for i in range(sample_count):
            y = i * step
            agg = 0.0
            for rule in triggered:
                conseq_mu = trapmf(y, out_defs[rule["consequent"]])
                clipped = min(rule["firing_strength"], conseq_mu)
                if clipped > agg:
                    agg = clipped
            numerator += y * agg
            denominator += agg
        score = (numerator / denominator) if denominator > 1e-12 else 5.0

    score = round(max(0.0, min(10.0, score)), 4)

    # Sort label thresholds ascending
    ordered_labels = sorted(thresholds.items(), key=lambda kv: kv[1])
    chosen_label = ordered_labels[-1][0]
    for label, cutoff in ordered_labels:
        if score <= cutoff + 1e-9:
            chosen_label = label
            break

    return memberships, triggered, score, chosen_label


def evaluate_scenarios(
    scenarios: list[Scenario],
    config: dict[str, Any] | None = None,
) -> list[ScenarioFuzzyResult]:
    cfg = config or load_fuzzy_config()
    results: list[ScenarioFuzzyResult] = []
    for sc in scenarios:
        values = {
            "risk": sc.risk,
            "complexity": sc.complexity,
            "time_criticality": sc.time_criticality,
            "training_value": sc.training_value,
        }
        memberships, triggered, score, label = evaluate_mamdani(values, cfg)
        results.append(
            ScenarioFuzzyResult(
                scenario_id=sc.scenario_id,
                memberships=memberships,
                triggered_rules=[TriggeredRule(**r) for r in triggered],
                fuzzy_score=score,
                fuzzy_label=label,
            )
        )
    return results
