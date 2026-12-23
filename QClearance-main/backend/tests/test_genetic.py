"""Unit tests for permutation-based Genetic Algorithm sequencer."""

from __future__ import annotations

import unittest

from backend.modules.runway.algorithms import genetic
from backend.modules.runway.priority_service import calculate_priorities
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestGeneticAlgorithm(unittest.TestCase):
    def test_ga_feasible_valid_permutation_and_deterministic(self) -> None:
        inst = generate_traffic_instance("S5", aircraft_count=10, random_seed=42)
        _, pmap, _ = calculate_priorities(inst)
        cfg = {"population_size": 24, "generations": 30, "seed": 123}
        r1 = genetic.solve(inst, pmap, algorithm_config=cfg)
        r2 = genetic.solve(inst, pmap, algorithm_config=cfg)

        self.assertTrue(r1.validation.is_feasible)
        self.assertEqual(len(r1.assignments), 10)
        self.assertEqual(set(r1.raw_sequence), {a.aircraft_id for a in inst.aircraft})
        self.assertEqual(r1.raw_sequence, r2.raw_sequence)
        self.assertEqual(r1.metrics.weighted_total_delay, r2.metrics.weighted_total_delay)
        self.assertIsNotNone(r1.convergence_history)
        self.assertEqual(len(r1.convergence_history), 30)
        self.assertIsNotNone(r1.ga_best_feasible_fitness)

    def test_ga_reports_blocked_runway_infeasible(self) -> None:
        s6 = generate_traffic_instance("S6", aircraft_count=5, random_seed=9)
        _, pmap, _ = calculate_priorities(s6)
        res = genetic.solve(s6, pmap, algorithm_config={"population_size": 12, "generations": 10})
        self.assertFalse(res.validation.is_feasible)
        self.assertEqual(len(res.unscheduled_aircraft), 5)


if __name__ == "__main__":
    unittest.main()
