"""Aircraft-level traffic instance generator grounded in S1-S6 operating contexts.

S1-S6 define environmental context only — each generated record is a distinct
individual aircraft arrival (`AircraftInput`).
"""

from __future__ import annotations

import random

from backend.models.runway import (
    AircraftInput,
    ClosedInterval,
    RunwayConfig,
    TrafficInstance,
)
from backend.modules.runway.config_loader import load_default_runway_config
from backend.modules.scenario_generator import get_template_by_id

AIRCRAFT_TYPES = [
    ("A320", "Medium"),
    ("B737", "Medium"),
    ("A321", "Medium"),
    ("A330", "Heavy"),
    ("B777", "Heavy"),
    ("B787", "Heavy"),
    ("CRJ9", "Light"),
    ("E190", "Light"),
]


def _clamp(value: float, lo: float = 0.0, hi: float = 10.0) -> float:
    return max(lo, min(hi, value))


def _rand_in(rng: random.Random, bounds: list[float]) -> float:
    return round(_clamp(rng.uniform(float(bounds[0]), float(bounds[1]))), 2)


def generate_traffic_instance(
    operating_scenario_id: str = "S3",
    aircraft_count: int = 10,
    random_seed: int = 42,
    runway: RunwayConfig | None = None,
    traffic_instance_id: str | None = None,
) -> TrafficInstance:
    """Generate a reproducible TrafficInstance for a selected S1-S6 context."""
    if aircraft_count < 1:
        raise ValueError("aircraft_count must be >= 1")

    scenario_id = operating_scenario_id.upper()
    if scenario_id == "CUSTOM":
        template = {
            "scenario_id": "CUSTOM",
            "name": "Custom Operating Context",
            "traffic_profile": {
                "readiness_spread_factor": 1.0,
                "fuel_urgency_range": [1.5, 8.0],
                "weather_impact_range": [1.5, 8.0],
                "delay_urgency_range": [1.5, 8.0],
                "emergency_probability": 0.15,
                "emergency_range": [0.0, 4.0],
                "runway_fully_closed": False,
                "default_closed_intervals": [],
            },
        }
    else:
        template = get_template_by_id(scenario_id)

    profile = template.get("traffic_profile", {})
    rng = random.Random(random_seed)

    if runway is None:
        base_rwy = load_default_runway_config()
        closed_intervals = [
            ClosedInterval(**iv) for iv in profile.get("default_closed_intervals", [])
        ]
        # Ensure runway horizon can comfortably accommodate larger synthetic counts
        # when not fully closed.
        min_needed_end = base_rwy.horizon_start_min + max(
            base_rwy.horizon_end_min - base_rwy.horizon_start_min,
            aircraft_count * base_rwy.minimum_separation_min + 24,
        )
        if profile.get("runway_fully_closed"):
            closed_intervals = [
                ClosedInterval(
                    start_min=base_rwy.horizon_start_min,
                    end_min=min_needed_end,
                    reason=(
                        closed_intervals[0].reason
                        if closed_intervals
                        else "S6 runway unavailable / safety closure"
                    ),
                )
            ]
        runway_cfg = base_rwy.model_copy(
            update={
                "horizon_end_min": min_needed_end,
                "closed_intervals": closed_intervals,
            }
        )
    else:
        runway_cfg = runway

    horizon_start = runway_cfg.horizon_start_min
    horizon_end = runway_cfg.horizon_end_min
    horizon_span = max(0, horizon_end - horizon_start)
    sep = runway_cfg.minimum_separation_min

    # Choose readiness spacing so aircraft arrive across the earlier part of the horizon
    # leaving room for sequencing/separation delays within the horizon.
    spread_factor = float(profile.get("readiness_spread_factor", 1.0))
    usable_arrival_span = max(1, min(horizon_span, int(horizon_span * 0.55)))
    avg_step = max(1.0, min(sep * spread_factor, usable_arrival_span / max(1, aircraft_count)))

    force_emergencies = int(profile.get("force_emergency_count", 0))
    forced_indices: set[int] = set()
    if force_emergencies > 0:
        count_to_force = min(force_emergencies, aircraft_count)
        forced_indices = set(rng.sample(range(aircraft_count), count_to_force))

    aircraft: list[AircraftInput] = []
    for idx in range(aircraft_count):
        ac_type, wake_cat = rng.choice(AIRCRAFT_TYPES)
        base_ready = horizon_start + int(round(idx * avg_step + rng.uniform(-1.0, 2.0)))
        readiness = max(horizon_start, min(horizon_end, base_ready))
        # Keep readiness comfortably inside horizon when runway has room for sequencing
        if horizon_span >= aircraft_count * sep + 6:
            readiness = min(readiness, horizon_end - sep * 2)

        fuel_u = _rand_in(rng, profile.get("fuel_urgency_range", [1.0, 7.0]))
        weather_u = _rand_in(rng, profile.get("weather_impact_range", [1.0, 7.0]))
        delay_u = _rand_in(rng, profile.get("delay_urgency_range", [1.0, 7.0]))

        declared_event: str | None = None
        if idx in forced_indices:
            emerg_u = round(rng.uniform(8.0, 10.0), 2)
            fuel_u = round(max(fuel_u, rng.uniform(6.5, 9.5)), 2)
            declared_event = "Declared emergency (synthetic)"
        elif rng.random() < float(profile.get("emergency_probability", 0.0)):
            emerg_u = round(rng.uniform(7.0, 9.5), 2)
            declared_event = "Elevated emergency alert (synthetic)"
        else:
            emerg_u = _rand_in(rng, profile.get("emergency_range", [0.0, 3.0]))

        if scenario_id == "S4" and idx % 3 == 0:
            fuel_u = round(rng.uniform(8.2, 10.0), 2)
            declared_event = declared_event or "Low-fuel urgency (synthetic)"

        aircraft.append(
            AircraftInput(
                aircraft_id=f"AC{idx + 1:02d}",
                aircraft_type=ac_type,
                readiness_time_min=int(readiness),
                fuel_urgency=fuel_u,
                weather_impact=weather_u,
                delay_urgency=delay_u,
                emergency_severity=emerg_u,
                wake_category=wake_cat,
                declared_event=declared_event,
                notes=f"Generated under {scenario_id} context (synthetic).",
            )
        )

    instance_id = traffic_instance_id or f"{scenario_id}-{aircraft_count}AC-SEED{random_seed}"
    return TrafficInstance(
        traffic_instance_id=instance_id,
        operating_scenario_id=scenario_id,
        runway_config=runway_cfg,
        aircraft=aircraft,
        random_seed=random_seed,
        generation_metadata={
            "operating_scenario_name": template.get("name", scenario_id),
            "generator": "traffic_generator.generate_traffic_instance",
            "readiness_spread_factor": spread_factor,
            "runway_status": runway_cfg.runway_status(),
            "synthetic": True,
        },
    )
