"""Unit tests for FCFS baseline sequencer."""

from __future__ import annotations

import unittest

from backend.models.runway import AircraftInput, ClosedInterval, RunwayConfig, TrafficInstance
from backend.modules.runway.algorithms import fcfs
from backend.modules.runway.priority_service import calculate_priorities
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestFCFS(unittest.TestCase):
    def test_fcfs_ignores_priority_and_preserves_readiness_order(self) -> None:
        inst = TrafficInstance(
            traffic_instance_id="FCFS-ORDER",
            runway_config=RunwayConfig(horizon_start_min=0, horizon_end_min=30, minimum_separation_min=3),
            aircraft=[
                AircraftInput(aircraft_id="EARLY_LOW", readiness_time_min=5, fuel_urgency=1, weather_impact=1, delay_urgency=1, emergency_severity=0),
                AircraftInput(aircraft_id="LATE_EMERG", readiness_time_min=6, fuel_urgency=10, weather_impact=9, delay_urgency=9, emergency_severity=10),
                AircraftInput(aircraft_id="TIE_A", readiness_time_min=5, fuel_urgency=0, weather_impact=0, delay_urgency=0, emergency_severity=0),
            ],
        )
        _, pmap, _ = calculate_priorities(inst)
        res = fcfs.solve(inst, pmap)
        self.assertTrue(res.validation.is_feasible)
        # Earliest readiness (5) with aircraft_id tie-break: EARLY_LOW before TIE_A before LATE_EMERG
        self.assertEqual(res.raw_sequence, ["EARLY_LOW", "TIE_A", "LATE_EMERG"])
        self.assertEqual([a.landing_time_min for a in res.assignments], [5, 8, 11])
        self.assertFalse(res.parameters["uses_priority_score"])

    def test_fcfs_respects_closures_and_reports_infeasible_on_s6(self) -> None:
        inst = TrafficInstance(
            traffic_instance_id="FCFS-CLOSURE",
            runway_config=RunwayConfig(
                horizon_start_min=0,
                horizon_end_min=30,
                minimum_separation_min=3,
                closed_intervals=[ClosedInterval(start_min=6, end_min=9)],
            ),
            aircraft=[
                AircraftInput(aircraft_id="A1", readiness_time_min=5, fuel_urgency=3, weather_impact=3, delay_urgency=3, emergency_severity=0),
                AircraftInput(aircraft_id="A2", readiness_time_min=6, fuel_urgency=5, weather_impact=4, delay_urgency=4, emergency_severity=0),
            ],
        )
        _, pmap, _ = calculate_priorities(inst)
        res = fcfs.solve(inst, pmap)
        self.assertTrue(res.validation.is_feasible)
        self.assertEqual([a.landing_time_min for a in res.assignments], [5, 10])

        s6 = generate_traffic_instance("S6", aircraft_count=5, random_seed=1)
        _, pmap_s6, _ = calculate_priorities(s6)
        res_s6 = fcfs.solve(s6, pmap_s6)
        self.assertFalse(res_s6.validation.is_feasible)
        self.assertEqual(len(res_s6.unscheduled_aircraft), 5)


if __name__ == "__main__":
    unittest.main()
