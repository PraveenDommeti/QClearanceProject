"""Unit & API tests for human-in-the-loop review and revalidation."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import app
from backend.modules.runway.traffic_generator import generate_traffic_instance


class TestHumanReview(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.prev_db = os.environ.get("QCLEARANCE_DB_PATH")
        os.environ["QCLEARANCE_DB_PATH"] = str(Path(self.tmpdir.name) / "review_test.db")
        self.client = TestClient(app)

        inst = generate_traffic_instance("S5", aircraft_count=5, random_seed=11).model_dump()
        resp = self.client.post(
            "/api/runway/sequencing/compare",
            json={
                "traffic_instance_id": inst["traffic_instance_id"],
                "operating_scenario_id": "S5",
                "random_seed": 11,
                "runway": inst["runway_config"],
                "aircraft": inst["aircraft"],
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.run_data = resp.json()
        self.run_id = self.run_data["run_id"]

    def tearDown(self) -> None:
        if self.prev_db is None:
            os.environ.pop("QCLEARANCE_DB_PATH", None)
        else:
            os.environ["QCLEARANCE_DB_PATH"] = self.prev_db
        self.tmpdir.cleanup()

    def test_modify_revalidates_and_blocks_infeasible_approval(self) -> None:
        base_assign = self.run_data["recommendation"]["assignments"]
        # Force an illegal separation collision
        bad_edit = [dict(a) for a in base_assign]
        bad_edit[1]["landing_time_min"] = bad_edit[0]["landing_time_min"]

        mod = self.client.post(
            f"/api/runway/experiments/{self.run_id}/review",
            json={
                "reviewer": "Dr. Smith",
                "action": "MODIFY",
                "comments": "Testing collision detection",
                "modified_assignments": bad_edit,
            },
        )
        self.assertEqual(mod.status_code, 200)
        self.assertEqual(mod.json()["status"], "MODIFIED_PENDING_REVALIDATION")
        self.assertFalse(mod.json()["validation"]["is_feasible"])

        # Attempting to APPROVE the infeasible modified schedule must return 422
        approve_bad = self.client.post(
            f"/api/runway/experiments/{self.run_id}/review",
            json={
                "reviewer": "Dr. Smith",
                "action": "APPROVE",
                "comments": "Should fail",
            },
        )
        self.assertEqual(approve_bad.status_code, 422)

    def test_approve_valid_schedule_and_reject_audit_trail(self) -> None:
        base_assign = self.run_data["recommendation"]["assignments"]
        app_resp = self.client.post(
            f"/api/runway/experiments/{self.run_id}/review",
            json={
                "reviewer": "Controller A",
                "action": "APPROVE",
                "comments": "Feasible schedule reviewed",
                "modified_assignments": base_assign,
            },
        )
        self.assertEqual(app_resp.status_code, 200)
        self.assertEqual(app_resp.json()["status"], "APPROVED")

        rej_resp = self.client.post(
            f"/api/runway/experiments/{self.run_id}/review",
            json={
                "reviewer": "Supervisor B",
                "action": "REJECT",
                "comments": "Requesting new weather context",
            },
        )
        self.assertEqual(rej_resp.status_code, 200)
        self.assertEqual(rej_resp.json()["status"], "REJECTED")

        hist = self.client.get(f"/api/runway/experiments/{self.run_id}/review")
        self.assertEqual(hist.status_code, 200)
        self.assertEqual(hist.json()["status"], "REJECTED")
        self.assertEqual(len(hist.json()["history"]), 2)


if __name__ == "__main__":
    unittest.main()
