"""Integration and API end-to-end tests for comparison, exports, and N=5/10/12/20."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import app
from backend.models.runway import (
    AlgorithmSelection,
    ClosedInterval,
    RunwayConfig,
    ScheduleAssignment,
)
from backend.modules.runway.comparison import run_comparison, select_recommendation
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.metrics import evaluate_schedule_metrics
from backend.modules.runway.priority_service import calculate_priorities
from backend.modules.runway.traffic_generator import generate_traffic_instance
from backend.modules.runway.algorithms.base import finalize_algorithm_result


class TestComparisonAndAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.prev_db = os.environ.get("QCLEARANCE_DB_PATH")
        os.environ["QCLEARANCE_DB_PATH"] = str(Path(self.tmpdir.name) / "test_runs.db")
        self.client = TestClient(app)

    def tearDown(self) -> None:
        if self.prev_db is None:
            os.environ.pop("QCLEARANCE_DB_PATH", None)
        else:
            os.environ["QCLEARANCE_DB_PATH"] = self.prev_db
        self.tmpdir.cleanup()

    def test_infeasible_schedule_cannot_win_recommendation(self) -> None:
        inst = generate_traffic_instance("S1", aircraft_count=3, random_seed=1)
        _, pmap, _ = calculate_priorities(inst)
        # Fabricate an infeasible schedule with zero delay (illegal simultaneous slots)
        bad_assign = [
            ScheduleAssignment(aircraft_id=a.aircraft_id, landing_time_min=0, delay_min=0)
            for a in inst.aircraft
        ]
        bad_res = finalize_algorithm_result(
            algorithm="QUBO",
            strategy="fake_bad",
            display_name="Bad",
            traffic_instance=inst,
            priority_map=pmap,
            assignments=bad_assign,
            runtime_ms=0.1,
        )
        # Valid feasible schedule
        good_res = run_comparison(
            inst,
            selection=AlgorithmSelection(fcfs=True, greedy=False, ga=False, qubo=False),
        ).algorithm_results[0]

        rec = select_recommendation(inst, [bad_res, good_res])
        self.assertEqual(rec.status, "PENDING_REVIEW")
        self.assertEqual(rec.selected_algorithm, "FCFS")
        self.assertIn("QUBO:fake_bad", rec.ineligible_reasons)

        # When NONE are feasible
        rec_none = select_recommendation(inst, [bad_res])
        self.assertEqual(rec_none.status, "NO_FEASIBLE_SCHEDULE")
        self.assertIsNone(rec_none.selected_algorithm)

    def test_s6_returns_runway_unavailable_status(self) -> None:
        inst = generate_traffic_instance("S6", aircraft_count=5, random_seed=42)
        record = run_comparison(inst)
        self.assertEqual(record.runway_status, "BLOCKED")
        self.assertEqual(record.recommendation.status, "RUNWAY_UNAVAILABLE")
        self.assertIsNone(record.recommendation.selected_algorithm)

    def test_end_to_end_api_five_method_study_and_exports(self) -> None:
        gen = self.client.post(
            "/api/runway/traffic/generate",
            json={"operating_scenario_id": "S5", "aircraft_count": 5, "random_seed": 42},
        )
        self.assertEqual(gen.status_code, 200)
        ti = gen.json()["traffic_instance"]

        val = self.client.post("/api/runway/traffic/validate", json={"traffic_instance": ti})
        self.assertEqual(val.status_code, 200)
        self.assertTrue(val.json()["valid"])

        pr = self.client.post("/api/runway/priority/calculate", json={"traffic_instance": ti})
        self.assertEqual(pr.status_code, 200)
        self.assertEqual(len(pr.json()["priority_results"]), 5)

        cmp_resp = self.client.post(
            "/api/runway/sequencing/compare",
            json={
                "traffic_instance_id": ti["traffic_instance_id"],
                "operating_scenario_id": ti["operating_scenario_id"],
                "random_seed": 42,
                "runway": ti["runway_config"],
                "aircraft": ti["aircraft"],
                "algorithms": {
                    "fcfs": True,
                    "greedy": True,
                    "greedy_strategy": "both",
                    "ga": True,
                    "qubo": True,
                },
            },
        )
        self.assertEqual(cmp_resp.status_code, 200)
        run = cmp_resp.json()
        self.assertEqual(len(run["algorithm_results"]), 5)
        self.assertEqual(run["recommendation"]["status"], "PENDING_REVIEW")

        run_id = run["run_id"]
        hist = self.client.get("/api/runway/experiments")
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(hist.json()["experiments"][0]["run_id"], run_id)

        detail = self.client.get(f"/api/runway/experiments/{run_id}")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["random_seed"], 42)

        exp_csv = self.client.get(f"/api/runway/experiments/{run_id}/export.csv")
        exp_json = self.client.get(f"/api/runway/experiments/{run_id}/export.json")
        self.assertEqual(exp_csv.status_code, 200)
        self.assertIn("METHOD_SUMMARY", exp_csv.text)
        self.assertIn("ASSIGNMENTS", exp_csv.text)
        self.assertEqual(exp_json.status_code, 200)

    def test_end_to_end_sizes_10_12_20(self) -> None:
        for n in (5, 10, 12, 20):
            inst = generate_traffic_instance("S3", aircraft_count=n, random_seed=42)
            rec = run_comparison(
                inst,
                selection=AlgorithmSelection(
                    fcfs=True,
                    greedy=True,
                    greedy_strategy="priority_first",
                    ga=True,
                    qubo=True,
                    ga_params={"population_size": 24, "generations": 30},
                    qubo_params={"num_reads": 4, "sweeps_per_read": 150},
                ),
            )
            self.assertEqual(len(rec.algorithm_results), 4)
            # At least FCFS, Greedy, GA must be feasible at every tested size
            by_algo = {r.algorithm: r for r in rec.algorithm_results}
            self.assertTrue(by_algo["FCFS"].validation.is_feasible, f"FCFS failed at N={n}")
            self.assertTrue(by_algo["GREEDY"].validation.is_feasible, f"Greedy failed at N={n}")
            self.assertTrue(by_algo["GA"].validation.is_feasible, f"GA failed at N={n}")
            self.assertEqual(rec.recommendation.status, "PENDING_REVIEW")

    def test_single_algorithm_endpoint_and_config_endpoints(self) -> None:
        self.assertEqual(self.client.get("/api/runway/config").status_code, 200)
        self.assertEqual(self.client.get("/api/runway/algorithms").status_code, 200)

        inst = generate_traffic_instance("S2", aircraft_count=6, random_seed=77).model_dump()
        single = self.client.post(
            "/api/runway/sequencing/greedy",
            json={
                "traffic_instance_id": inst["traffic_instance_id"],
                "operating_scenario_id": "S2",
                "random_seed": 77,
                "runway": inst["runway_config"],
                "aircraft": inst["aircraft"],
                "strategy": "incremental_cost",
            },
        )
        self.assertEqual(single.status_code, 200)
        self.assertEqual(single.json()["result"]["strategy"], "incremental_cost")


if __name__ == "__main__":
    unittest.main()
