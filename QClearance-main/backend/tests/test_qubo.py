"""Unit tests for QUBO formulation parity and custom classical SA solver."""

from __future__ import annotations

import itertools
import unittest

from backend.models.runway import AircraftInput, RunwayConfig, TrafficInstance
from backend.modules.runway.algorithms import qubo_sa
from backend.modules.runway.priority_service import calculate_priorities
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestQUBO(unittest.TestCase):
    def test_matrix_energy_matches_direct_energy_for_all_states_on_tiny_instance(self) -> None:
        inst = TrafficInstance(
            traffic_instance_id="TINY-QUBO",
            runway_config=RunwayConfig(horizon_start_min=0, horizon_end_min=4, minimum_separation_min=3),
            aircraft=[
                AircraftInput(aircraft_id="A1", readiness_time_min=1, fuel_urgency=2, weather_impact=1, delay_urgency=1, emergency_severity=0),
                AircraftInput(aircraft_id="A2", readiness_time_min=1, fuel_urgency=9, weather_impact=7, delay_urgency=8, emergency_severity=9),
            ],
        )
        _, pmap, _ = calculate_priorities(inst)
        problem = qubo_sa.build_qubo_problem(
            inst.aircraft, pmap, inst.runway_config, penalty_mode="fixed", fixed_penalty_a=50.0, fixed_penalty_b=50.0
        )
        Q, offset = qubo_sa.build_qubo_matrix(problem)
        num_vars = len(problem.variables)
        self.assertLessEqual(num_vars, 10)  # exhaustive check of all 2^num_vars states

        for bits in itertools.product((0, 1), repeat=num_vars):
            state = list(bits)
            mat_e = qubo_sa.evaluate_qubo_matrix_energy(Q, offset, state)
            dir_e = qubo_sa.compute_direct_energy(state, problem)
            self.assertAlmostEqual(mat_e, dir_e, places=9)

        # Verify assignment penalty == 0 iff one-hot, and conflict penalty > 0 for simultaneous slots
        valid_state = [0] * num_vars
        valid_state[problem.var_by_ac_slot[0][4]] = 1  # A1 at T+4
        valid_state[problem.var_by_ac_slot[1][1]] = 1  # A2 at T+1 (gap 3 >= 3)
        j_valid = (
            pmap["A1"].priority_weight * 3.0
            + pmap["A2"].priority_weight * 0.0
        )
        self.assertAlmostEqual(qubo_sa.compute_direct_energy(valid_state, problem), j_valid, places=9)

        # Simultaneous collision at T+1 adds separation penalty B = 50
        clash_state = [0] * num_vars
        clash_state[problem.var_by_ac_slot[0][1]] = 1
        clash_state[problem.var_by_ac_slot[1][1]] = 1
        self.assertAlmostEqual(qubo_sa.compute_direct_energy(clash_state, problem), 50.0, places=9)

        # Missing assignment adds A = 50 per missing aircraft
        empty_state = [0] * num_vars
        self.assertAlmostEqual(qubo_sa.compute_direct_energy(empty_state, problem), 100.0, places=9)

    def test_adaptive_and_fixed_modes_report_raw_and_best_feasible_separately(self) -> None:
        inst = generate_traffic_instance("S3", aircraft_count=5, random_seed=42)
        _, pmap, _ = calculate_priorities(inst)

        res_adapt = qubo_sa.solve(
            inst, pmap, algorithm_config={"penalty_mode": "adaptive", "seed": 42, "num_reads": 6, "sweeps_per_read": 250}
        )
        self.assertIsNotNone(res_adapt.qubo_details)
        self.assertEqual(res_adapt.qubo_details.solver_backend, "custom_classical_sa")
        self.assertFalse(res_adapt.fallback_used)
        self.assertFalse(res_adapt.qubo_details.fallback_used)
        self.assertIsNotNone(res_adapt.raw_lowest_energy_state)
        self.assertIsInstance(res_adapt.raw_state_feasible, bool)
        self.assertGreaterEqual(res_adapt.qubo_details.penalty_a, res_adapt.qubo_details.reference_bound_j or 0)

        # Reproducibility with same seed
        res_adapt_2 = qubo_sa.solve(
            inst, pmap, algorithm_config={"penalty_mode": "adaptive", "seed": 42, "num_reads": 6, "sweeps_per_read": 250}
        )
        self.assertEqual(res_adapt.qubo_details.raw_lowest_energy, res_adapt_2.qubo_details.raw_lowest_energy)

        # Paper fixed penalty mode A=B=50
        res_fixed = qubo_sa.solve(
            inst, pmap, algorithm_config={"penalty_mode": "fixed", "fixed_penalty_a": 50.0, "fixed_penalty_b": 50.0, "seed": 42}
        )
        self.assertEqual(res_fixed.qubo_details.penalty_mode, "fixed")
        self.assertEqual(res_fixed.qubo_details.penalty_a, 50.0)
        self.assertEqual(res_fixed.qubo_details.penalty_b, 50.0)

    def test_s6_blocked_runway_returns_no_variables_and_no_fallback(self) -> None:
        s6 = generate_traffic_instance("S6", aircraft_count=5, random_seed=1)
        _, pmap, _ = calculate_priorities(s6)
        res = qubo_sa.solve(s6, pmap)
        self.assertFalse(res.validation.is_feasible)
        self.assertFalse(res.raw_state_feasible)
        self.assertIsNone(res.best_feasible_state)
        self.assertFalse(res.fallback_used)
        self.assertEqual(res.qubo_details.num_variables, 0)


if __name__ == "__main__":
    unittest.main()
