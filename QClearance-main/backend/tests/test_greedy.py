"""Unit tests for Greedy sequencer (priority_first and incremental_cost)."""

from __future__ import annotations

import unittest

from backend.models.runway import AircraftInput, RunwayConfig, TrafficInstance
from backend.modules.runway.algorithms import greedy
from backend.modules.runway.priority_service import calculate_priorities


class TestGreedy(unittest.TestCase):
    def setUp(self) -> None:
        self.instance = TrafficInstance(
            traffic_instance_id="GREEDY-TEST",
            runway_config=RunwayConfig(horizon_start_min=0, horizon_end_min=40, minimum_separation_min=3),
            aircraft=[
                AircraftInput(aircraft_id="A1", readiness_time_min=5, fuel_urgency=1, weather_impact=1, delay_urgency=1, emergency_severity=0),
                AircraftInput(aircraft_id="A2", readiness_time_min=5, fuel_urgency=9, weather_impact=8, delay_urgency=9, emergency_severity=10),
                AircraftInput(aircraft_id="A3", readiness_time_min=6, fuel_urgency=6, weather_impact=5, delay_urgency=6, emergency_severity=4),
            ],
        )
        _, self.pmap, _ = calculate_priorities(self.instance)

    def test_priority_first_picks_highest_priority_ready_aircraft(self) -> None:
        res = greedy.solve(self.instance, self.pmap, algorithm_config={"strategy": "priority_first"})
        self.assertTrue(res.validation.is_feasible)
        self.assertEqual(res.strategy, "priority_first")
        self.assertEqual(res.raw_sequence[0], "A2")
        self.assertEqual(res.raw_sequence, ["A2", "A3", "A1"])

    def test_incremental_cost_returns_feasible_schedule(self) -> None:
        res = greedy.solve(self.instance, self.pmap, algorithm_config={"strategy": "incremental_cost"})
        self.assertTrue(res.validation.is_feasible)
        self.assertEqual(res.strategy, "incremental_cost")
        self.assertEqual(set(res.raw_sequence), {"A1", "A2", "A3"})

    def test_rejects_unknown_strategy(self) -> None:
        with self.assertRaises(ValueError):
            greedy.solve(self.instance, self.pmap, algorithm_config={"strategy": "bogus"})


if __name__ == "__main__":
    unittest.main()
