"""Phase-I S1-S6 operating-condition template loader/generator.

Does NOT generate individual aircraft. For aircraft-level traffic generation,
see ``backend.modules.runway.traffic_generator``.
"""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

from backend.models import Scenario

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
SCENARIOS_PATH = DATA_DIR / "scenarios.json"


def _clamp(value: float, lo: float = 0.0, hi: float = 10.0) -> float:
    return max(lo, min(hi, value))


def load_raw_templates() -> list[dict[str, Any]]:
    with SCENARIOS_PATH.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)
    return list(payload["scenarios"])


def generate_scenarios(
    jitter: bool = False,
    jitter_amplitude: float = 0.5,
    seed: int = 42,
) -> list[Scenario]:
    """Return S1-S6 operating-condition templates with optional seeded jitter."""
    raw = load_raw_templates()
    rng = random.Random(seed)
    out: list[Scenario] = []

    for item in raw:
        vals = {
            "risk": float(item["risk"]),
            "complexity": float(item["complexity"]),
            "time_criticality": float(item["time_criticality"]),
            "training_value": float(item["training_value"]),
        }
        if jitter and jitter_amplitude > 0:
            for key in vals:
                vals[key] = round(_clamp(vals[key] + rng.uniform(-jitter_amplitude, jitter_amplitude)), 3)

        out.append(
            Scenario(
                scenario_id=item["scenario_id"],
                name=item["name"],
                description=item["description"],
                metadata={
                    "template_scope": "operating_condition_only",
                    "traffic_profile": item.get("traffic_profile", {}),
                },
                **vals,
            )
        )
    return out


def get_template_by_id(scenario_id: str) -> dict[str, Any]:
    for item in load_raw_templates():
        if item["scenario_id"].upper() == scenario_id.upper():
            return item
    raise KeyError(f"Unknown operating scenario template: {scenario_id}")
