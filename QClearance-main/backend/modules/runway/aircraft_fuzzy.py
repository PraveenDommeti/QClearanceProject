"""Phase-II aircraft-level Mamdani fuzzy urgency engine.

Uses ONLY the four aircraft-level criteria:
fuel_urgency, weather_impact, delay_urgency, emergency_severity.
Scenario-level ``training_value`` is NOT used here.
"""

from __future__ import annotations

from typing import Any

from backend.models.runway import AircraftInput, AircraftTriggeredRule
from backend.modules.fuzzy_priority import evaluate_mamdani
from backend.modules.runway.config_loader import load_aircraft_fuzzy_config


def evaluate_aircraft_fuzzy(
    aircraft: AircraftInput,
    config: dict[str, Any] | None = None,
) -> tuple[dict[str, dict[str, float]], list[AircraftTriggeredRule], float, str]:
    cfg = config or load_aircraft_fuzzy_config()
    values = {
        "fuel_urgency": aircraft.fuel_urgency,
        "weather_impact": aircraft.weather_impact,
        "delay_urgency": aircraft.delay_urgency,
        "emergency_severity": aircraft.emergency_severity,
    }
    memberships, raw_rules, score, label = evaluate_mamdani(values, cfg)
    rules = [AircraftTriggeredRule(**r) for r in raw_rules]
    return memberships, rules, score, label
