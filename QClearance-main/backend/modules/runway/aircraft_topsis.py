"""Phase-II aircraft-level TOPSIS multi-criteria ranking within one traffic instance."""

from __future__ import annotations

from typing import Any

from backend.models.runway import AircraftInput, PriorityConfig
from backend.modules.topsis import compute_topsis


def rank_aircraft_topsis(
    aircraft: list[AircraftInput],
    priority_config: PriorityConfig,
) -> list[dict[str, Any]]:
    criteria = [c.model_dump() for c in priority_config.criteria]
    items = [
        (
            ac.aircraft_id,
            {
                "fuel_urgency": ac.fuel_urgency,
                "weather_impact": ac.weather_impact,
                "delay_urgency": ac.delay_urgency,
                "emergency_severity": ac.emergency_severity,
            },
        )
        for ac in aircraft
    ]
    return compute_topsis(items, criteria)
