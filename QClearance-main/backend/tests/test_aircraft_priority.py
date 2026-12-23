"""Unit tests for Phase-II aircraft-level fuzzy + TOPSIS priority service."""

from __future__ import annotations

import unittest

from backend.models.runway import AircraftInput, TrafficInstance
from backend.modules.runway.priority_service import calculate_priorities, resolve_priority_config
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestAircraftPriority(unittest.TestCase):
    def test_default_weights_match_spec_and_sum_to_one(self) -> None:
        cfg = resolve_priority_config()
        weights = {c.key: c.weight for c in cfg.criteria}
        self.assertEqual(
            weights,
            {
                "fuel_urgency": 0.30,
                "weather_impact": 0.20,
                "delay_urgency": 0.20,
                "emergency_severity": 0.30,
            },
        )
        self.assertAlmostEqual(sum(weights.values()), 1.0, places=9)
        self.assertEqual(cfg.priority_mode, "topsis_only")

    def test_rejects_invalid_weight_override(self) -> None:
        with self.assertRaises(ValueError):
            resolve_priority_config(weights_override={"fuel_urgency": 0.8})

    def test_rejects_training_value_weight_override(self) -> None:
        with self.assertRaises(ValueError):
            resolve_priority_config(weights_override={"training_value": 0.2})

    def test_topsis_only_matches_closeness_and_weight_formula(self) -> None:
        inst = generate_traffic_instance("S5", aircraft_count=10, random_seed=42)
        results, pmap, cfg = calculate_priorities(inst, resolve_priority_config(priority_mode="topsis_only"))
        self.assertEqual(cfg.priority_mode, "topsis_only")
        self.assertEqual(sorted(r.topsis_rank for r in results), list(range(1, 11)))
        for r in results:
            self.assertIn(r.fuzzy_label, {"Low", "Medium", "High", "Critical"})
            self.assertAlmostEqual(r.priority_score, r.topsis_score, places=6)
            self.assertAlmostEqual(r.priority_weight, 1.0 + 9.0 * r.priority_score, places=5)
            self.assertIsNone(r.blend_alpha)
            self.assertEqual(pmap[r.aircraft_id].priority_score, r.priority_score)

    def test_blended_mode_follows_configured_alpha(self) -> None:
        inst = generate_traffic_instance("S4", aircraft_count=6, random_seed=17)
        cfg = resolve_priority_config(priority_mode="blended", blend_alpha=0.4)
        results, _, _ = calculate_priorities(inst, cfg)
        for r in results:
            expected = round(0.4 * (r.fuzzy_score / 10.0) + 0.6 * r.topsis_score, 6)
            self.assertAlmostEqual(r.priority_score, expected, places=5)
            self.assertEqual(r.blend_alpha, 0.4)

    def test_reproducible_and_handles_single_aircraft(self) -> None:
        single = TrafficInstance(
            traffic_instance_id="SINGLE",
            aircraft=[
                AircraftInput(
                    aircraft_id="AC01",
                    readiness_time_min=5,
                    fuel_urgency=7.0,
                    weather_impact=5.0,
                    delay_urgency=6.0,
                    emergency_severity=8.0,
                )
            ],
        )
        r1, _, _ = calculate_priorities(single)
        r2, _, _ = calculate_priorities(single)
        self.assertEqual(r1[0].priority_score, r2[0].priority_score)
        self.assertEqual(r1[0].topsis_rank, 1)
        self.assertTrue(r1[0].is_emergency)


if __name__ == "__main__":
    unittest.main()
