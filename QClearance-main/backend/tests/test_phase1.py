"""Phase-I regression tests (12 tests preserving S1-S6 catalog endpoints)."""

from __future__ import annotations

import unittest

from fastapi.testclient import TestClient

from backend.app import app
from backend.modules import future_sequencing
from backend.modules.fuzzy_priority import evaluate_scenarios
from backend.modules.pipeline import run_phase1_pipeline
from backend.modules.scenario_generator import generate_scenarios
from backend.modules.topsis import rank_scenarios


class TestPhase1Backend(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_01_loads_six_templates_s1_to_s6(self) -> None:
        scenarios = generate_scenarios(jitter=False)
        self.assertEqual([s.scenario_id for s in scenarios], ["S1", "S2", "S3", "S4", "S5", "S6"])

    def test_02_jitter_is_reproducible_with_seed(self) -> None:
        a = generate_scenarios(jitter=True, jitter_amplitude=0.8, seed=123)
        b = generate_scenarios(jitter=True, jitter_amplitude=0.8, seed=123)
        self.assertEqual([s.model_dump() for s in a], [s.model_dump() for s in b])

    def test_03_fuzzy_scores_and_labels_valid(self) -> None:
        scenarios = generate_scenarios()
        fz = evaluate_scenarios(scenarios)
        self.assertEqual(len(fz), 6)
        for item in fz:
            self.assertGreaterEqual(item.fuzzy_score, 0.0)
            self.assertLessEqual(item.fuzzy_score, 10.0)
            self.assertIn(item.fuzzy_label, {"Low", "Medium", "High"})
            self.assertGreater(len(item.triggered_rules), 0)

    def test_04_topsis_ranks_are_bijective_1_to_6(self) -> None:
        scenarios = generate_scenarios()
        ranked, weights = rank_scenarios(scenarios)
        self.assertAlmostEqual(sum(weights.values()), 1.0, places=6)
        self.assertEqual(sorted(r.rank for r in ranked), [1, 2, 3, 4, 5, 6])
        for r in ranked:
            self.assertGreaterEqual(r.closeness_score, 0.0)
            self.assertLessEqual(r.closeness_score, 1.0)

    def test_05_topsis_rejects_bad_weight_sum(self) -> None:
        scenarios = generate_scenarios()
        with self.assertRaises(ValueError):
            rank_scenarios(scenarios, weights_override={"risk": 0.9})

    def test_06_phase1_pipeline_combines_fuzzy_and_topsis(self) -> None:
        res = run_phase1_pipeline()
        self.assertEqual(len(res.combined), 6)
        self.assertIn("S1-S6", res.scope_warning)

    def test_07_health_endpoint(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")

    def test_08_scenarios_endpoint_marks_template_scope(self) -> None:
        resp = self.client.get("/api/scenarios")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(len(body["scenarios"]), 6)
        self.assertIn("NOT individual aircraft", body["scope_warning"])

    def test_09_fuzzy_and_topsis_endpoints(self) -> None:
        fz = self.client.post("/api/fuzzy/evaluate", json={"jitter": False})
        tp = self.client.post("/api/topsis/rank", json={"jitter": False})
        self.assertEqual(fz.status_code, 200)
        self.assertEqual(tp.status_code, 200)
        self.assertEqual(len(fz.json()["fuzzy_results"]), 6)
        self.assertEqual(len(tp.json()["topsis_results"]), 6)

    def test_10_phase1_results_and_exports(self) -> None:
        r_json = self.client.get("/api/phase1/export.json")
        r_csv = self.client.get("/api/phase1/export.csv")
        self.assertEqual(r_json.status_code, 200)
        self.assertEqual(r_csv.status_code, 200)
        self.assertIn("scenario_id,name,risk", r_csv.text)

    def test_11_methodology_endpoint(self) -> None:
        resp = self.client.get("/api/methodology")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("custom classical simulated annealing", resp.json()["architecture_notes"]["qubo_solver"].lower())

    def test_12_legacy_future_sequencing_remains_placeholder(self) -> None:
        for fn in (
            future_sequencing.fcfs_sequence,
            future_sequencing.greedy_sequence,
            future_sequencing.ga_sequence,
            future_sequencing.qubo_sequence,
        ):
            with self.assertRaises(NotImplementedError):
                fn()


if __name__ == "__main__":
    unittest.main()
