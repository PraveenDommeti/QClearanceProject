"""Unit tests for Phase-II aircraft, runway, and traffic instance models."""

from __future__ import annotations

import unittest

from pydantic import ValidationError

from backend.models.runway import (
    AIRCRAFT_CRITERIA_KEYS,
    AircraftInput,
    ClosedInterval,
    RunwayConfig,
    TrafficInstance,
)
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestAircraftModels(unittest.TestCase):
    def test_training_value_not_in_aircraft_model(self) -> None:
        self.assertNotIn("training_value", AircraftInput.model_fields)
        self.assertNotIn("training_value", AIRCRAFT_CRITERIA_KEYS)

    def test_rejects_duplicate_aircraft_ids(self) -> None:
        ac = AircraftInput(
            aircraft_id="AC01",
            readiness_time_min=5,
            fuel_urgency=5.0,
            weather_impact=3.0,
            delay_urgency=2.0,
            emergency_severity=1.0,
        )
        with self.assertRaises(ValidationError):
            TrafficInstance(traffic_instance_id="DUP", aircraft=[ac, ac])

    def test_rejects_out_of_range_criteria(self) -> None:
        with self.assertRaises(ValidationError):
            AircraftInput(
                aircraft_id="BAD",
                readiness_time_min=5,
                fuel_urgency=11.0,
                weather_impact=3.0,
                delay_urgency=2.0,
                emergency_severity=1.0,
            )

    def test_rejects_readiness_outside_horizon(self) -> None:
        ac = AircraftInput(
            aircraft_id="LATE",
            readiness_time_min=95,
            fuel_urgency=5.0,
            weather_impact=3.0,
            delay_urgency=2.0,
            emergency_severity=1.0,
        )
        with self.assertRaises(ValidationError):
            TrafficInstance(
                traffic_instance_id="OOB",
                runway_config=RunwayConfig(horizon_start_min=0, horizon_end_min=90),
                aircraft=[ac],
            )

    def test_s6_generates_blocked_runway_by_default(self) -> None:
        inst = generate_traffic_instance("S6", aircraft_count=8, random_seed=7)
        self.assertEqual(len(inst.aircraft), 8)
        self.assertEqual(inst.runway_config.runway_status(), "BLOCKED")
        self.assertEqual(inst.runway_config.allowed_slots(), [])

    def test_s1_to_s5_keep_aircraft_distinct_from_scenario_templates(self) -> None:
        inst = generate_traffic_instance("S5", aircraft_count=12, random_seed=99)
        self.assertEqual(len(inst.aircraft), 12)
        self.assertEqual(len({a.aircraft_id for a in inst.aircraft}), 12)
        emergencies = [a for a in inst.aircraft if a.emergency_severity >= 7.0]
        self.assertGreaterEqual(len(emergencies), 2)

    def test_closed_interval_validation(self) -> None:
        with self.assertRaises(ValidationError):
            ClosedInterval(start_min=30, end_min=10)

    def test_separation_matrix_lookup(self) -> None:
        rwy = RunwayConfig(
            minimum_separation_min=3,
            separation_matrix={"Heavy": {"Light": 5, "Heavy": 3}, "Light": {"Heavy": 2}},
        )
        self.assertEqual(rwy.required_separation("Heavy", "Light"), 5)
        self.assertEqual(rwy.required_separation("Light", "Heavy"), 2)
        self.assertEqual(rwy.required_separation("Medium", "Light"), 3)


if __name__ == "__main__":
    unittest.main()
