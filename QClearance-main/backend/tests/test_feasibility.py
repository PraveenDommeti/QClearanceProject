"""Unit tests for the shared hard-constraint feasibility checker."""

from __future__ import annotations

import unittest

from backend.models.runway import (
    AircraftInput,
    ClosedInterval,
    RunwayConfig,
    ScheduleAssignment,
    TrafficInstance,
)
from backend.modules.runway.feasibility import check_feasibility


class TestFeasibilityChecker(unittest.TestCase):
    def setUp(self) -> None:
        self.instance = TrafficInstance(
            traffic_instance_id="VAL-TEST",
            runway_config=RunwayConfig(
                horizon_start_min=0,
                horizon_end_min=30,
                minimum_separation_min=3,
                closed_intervals=[ClosedInterval(start_min=15, end_min=18, reason="Inspection")],
            ),
            aircraft=[
                AircraftInput(
                    aircraft_id="A1",
                    readiness_time_min=5,
                    fuel_urgency=4,
                    weather_impact=2,
                    delay_urgency=2,
                    emergency_severity=0,
                    wake_category="Heavy",
                ),
                AircraftInput(
                    aircraft_id="A2",
                    readiness_time_min=6,
                    fuel_urgency=8,
                    weather_impact=4,
                    delay_urgency=5,
                    emergency_severity=8,
                    wake_category="Light",
                ),
            ],
        )

    def test_valid_schedule_passes(self) -> None:
        rep = check_feasibility(
            self.instance,
            [
                ScheduleAssignment(aircraft_id="A1", landing_time_min=5, delay_min=0),
                ScheduleAssignment(aircraft_id="A2", landing_time_min=8, delay_min=2),
            ],
        )
        self.assertTrue(rep.is_feasible)
        self.assertEqual(rep.total_violations, 0)

    def test_catches_missing_duplicate_unknown(self) -> None:
        rep = check_feasibility(
            self.instance,
            [
                ScheduleAssignment(aircraft_id="A1", landing_time_min=5, delay_min=0),
                ScheduleAssignment(aircraft_id="A1", landing_time_min=10, delay_min=5),
                ScheduleAssignment(aircraft_id="ZZZ", landing_time_min=20, delay_min=0),
            ],
        )
        self.assertFalse(rep.is_feasible)
        self.assertEqual(rep.missing_aircraft, ["A2"])
        self.assertEqual(rep.duplicate_aircraft, ["A1"])
        self.assertEqual(rep.unknown_aircraft, ["ZZZ"])

    def test_catches_readiness_horizon_closure_separation_and_same_slot(self) -> None:
        rep = check_feasibility(
            self.instance,
            [
                ScheduleAssignment(aircraft_id="A1", landing_time_min=3, delay_min=-2),
                ScheduleAssignment(aircraft_id="A2", landing_time_min=3, delay_min=-3),
            ],
        )
        self.assertFalse(rep.is_feasible)
        self.assertEqual(len(rep.readiness_violations), 2)
        self.assertEqual(len(rep.same_slot_violations), 1)
        self.assertEqual(len(rep.separation_violations), 1)

        rep2 = check_feasibility(
            self.instance,
            [
                ScheduleAssignment(aircraft_id="A1", landing_time_min=16, delay_min=11),
                ScheduleAssignment(aircraft_id="A2", landing_time_min=35, delay_min=29),
            ],
        )
        self.assertFalse(rep2.is_feasible)
        self.assertEqual(len(rep2.closure_violations), 1)
        self.assertEqual(len(rep2.horizon_violations), 1)

    def test_catches_pair_dependent_separation_matrix_violation(self) -> None:
        rwy = RunwayConfig(
            horizon_start_min=0,
            horizon_end_min=30,
            minimum_separation_min=3,
            separation_matrix={"Heavy": {"Light": 5}},
        )
        rep = check_feasibility(
            self.instance,
            [
                ScheduleAssignment(aircraft_id="A1", landing_time_min=5, delay_min=0),
                ScheduleAssignment(aircraft_id="A2", landing_time_min=9, delay_min=3),
            ],
            runway_config=rwy,
        )
        self.assertFalse(rep.is_feasible)
        self.assertEqual(len(rep.separation_violations), 1)
        self.assertEqual(rep.separation_violations[0]["required_separation_min"], 5)


if __name__ == "__main__":
    unittest.main()
