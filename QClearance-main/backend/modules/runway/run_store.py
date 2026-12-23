"""SQLite persistence and CSV/JSON export for reproducible Phase-II experiments."""

from __future__ import annotations

import csv
import io
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

from backend.models.runway import ExperimentRecord, ReviewRecord

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "qclearance_runs.db"


def get_db_path(db_path: Path | str | None = None) -> Path:
    if db_path is not None:
        return Path(db_path)
    env_path = os.environ.get("QCLEARANCE_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


def _connect(db_path: Path | str | None = None) -> sqlite3.Connection:
    path = get_db_path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path | str | None = None) -> None:
    with closing(_connect(db_path)) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS experiments (
                run_id TEXT PRIMARY KEY,
                traffic_instance_id TEXT NOT NULL,
                operating_scenario_id TEXT,
                random_seed INTEGER NOT NULL,
                aircraft_count INTEGER NOT NULL,
                runway_status TEXT NOT NULL,
                selected_algorithm TEXT,
                recommendation_status TEXT NOT NULL,
                review_status TEXT NOT NULL,
                app_version TEXT NOT NULL,
                created_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reviews (
                review_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                reviewer TEXT NOT NULL,
                action TEXT NOT NULL,
                status TEXT NOT NULL,
                comments TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES experiments(run_id)
            )
            """
        )
        conn.commit()


def save_experiment(record: ExperimentRecord, db_path: Path | str | None = None) -> None:
    init_db(db_path)
    with closing(_connect(db_path)) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO experiments (
                run_id, traffic_instance_id, operating_scenario_id, random_seed,
                aircraft_count, runway_status, selected_algorithm, recommendation_status,
                review_status, app_version, created_at, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record.run_id,
                record.traffic_instance_id,
                record.operating_scenario_id,
                record.random_seed,
                len(record.traffic_instance.aircraft),
                record.runway_status,
                record.recommendation.selected_algorithm,
                record.recommendation.status,
                record.review_status,
                record.app_version,
                record.created_at,
                record.model_dump_json(),
            ),
        )
        conn.commit()


def list_experiments(limit: int = 100, db_path: Path | str | None = None) -> list[dict[str, Any]]:
    init_db(db_path)
    with closing(_connect(db_path)) as conn:
        rows = conn.execute(
            """
            SELECT run_id, traffic_instance_id, operating_scenario_id, random_seed,
                   aircraft_count, runway_status, selected_algorithm, recommendation_status,
                   review_status, app_version, created_at
            FROM experiments
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_experiment(run_id: str, db_path: Path | str | None = None) -> ExperimentRecord | None:
    init_db(db_path)
    with closing(_connect(db_path)) as conn:
        row = conn.execute(
            "SELECT payload_json FROM experiments WHERE run_id = ?",
            (run_id,),
        ).fetchone()
    if row is None:
        return None
    record = ExperimentRecord.model_validate_json(row["payload_json"])
    reviews = list_reviews(run_id, db_path=db_path)
    if reviews:
        record.latest_review = reviews[0]
        record.review_status = reviews[0].status
    return record


def save_review(review: ReviewRecord, db_path: Path | str | None = None) -> None:
    init_db(db_path)
    with closing(_connect(db_path)) as conn:
        conn.execute(
            """
            INSERT INTO reviews (
                review_id, run_id, reviewer, action, status, comments, timestamp, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                review.review_id,
                review.run_id,
                review.reviewer,
                review.action,
                review.status,
                review.comments,
                review.timestamp,
                review.model_dump_json(),
            ),
        )
        conn.execute(
            "UPDATE experiments SET review_status = ? WHERE run_id = ?",
            (review.status, review.run_id),
        )
        conn.commit()


def list_reviews(run_id: str, db_path: Path | str | None = None) -> list[ReviewRecord]:
    init_db(db_path)
    with closing(_connect(db_path)) as conn:
        rows = conn.execute(
            """
            SELECT payload_json FROM reviews
            WHERE run_id = ?
            ORDER BY timestamp DESC
            """,
            (run_id,),
        ).fetchall()
    return [ReviewRecord.model_validate_json(r["payload_json"]) for r in rows]


def export_experiment_csv(record: ExperimentRecord) -> str:
    """Export both method-level summary metrics and per-aircraft assignments."""
    buf = io.StringIO()
    writer = csv.writer(buf)

    writer.writerow(["# QClearance Phase-II Experiment Export", record.run_id])
    writer.writerow(["# Traffic Instance", record.traffic_instance_id, "Scenario", record.operating_scenario_id or "", "Seed", record.random_seed])
    writer.writerow(["# Disclaimer", record.disclaimer])
    writer.writerow([])

    writer.writerow(["## METHOD_SUMMARY"])
    writer.writerow(
        [
            "algorithm",
            "strategy",
            "display_name",
            "raw_feasible",
            "schedule_feasible",
            "source",
            "total_waiting_delay_min",
            "average_waiting_delay_min",
            "max_waiting_delay_min",
            "weighted_total_delay",
            "emergency_count",
            "emergency_delay_min",
            "emergency_max_delay_min",
            "priority_order_compliance_pct",
            "constraint_violation_count",
            "runtime_ms",
            "seed",
            "sequence",
        ]
    )
    for res in record.algorithm_results:
        m = res.metrics
        writer.writerow(
            [
                res.algorithm,
                res.strategy,
                res.display_name,
                res.raw_feasible,
                m.feasible,
                res.recommended_assignments_source,
                m.total_waiting_delay_min,
                m.average_waiting_delay_min,
                m.max_waiting_delay_min,
                m.weighted_total_delay,
                m.emergency_count,
                "" if m.emergency_delay_min is None else m.emergency_delay_min,
                "" if m.emergency_max_delay_min is None else m.emergency_max_delay_min,
                m.priority_order_compliance_pct,
                m.constraint_violation_count,
                res.runtime_ms,
                "" if res.seed is None else res.seed,
                " -> ".join(res.raw_sequence),
            ]
        )

    writer.writerow([])
    writer.writerow(["## ASSIGNMENTS"])
    writer.writerow(
        [
            "algorithm",
            "strategy",
            "slot_order",
            "aircraft_id",
            "readiness_time_min",
            "landing_time_min",
            "waiting_delay_min",
            "priority_score",
            "priority_weight",
            "fuzzy_label",
        ]
    )
    pr_by_id = {p.aircraft_id: p for p in record.priority_results}
    for res in record.algorithm_results:
        for idx, assign in enumerate(res.assignments, start=1):
            pr = pr_by_id.get(assign.aircraft_id)
            writer.writerow(
                [
                    res.algorithm,
                    res.strategy,
                    idx,
                    assign.aircraft_id,
                    pr.readiness_time_min if pr else "",
                    assign.landing_time_min,
                    assign.delay_min,
                    pr.priority_score if pr else "",
                    pr.priority_weight if pr else "",
                    pr.fuzzy_label if pr else "",
                ]
            )

    writer.writerow([])
    writer.writerow(["## RECOMMENDATION"])
    writer.writerow(["status", "selected_algorithm", "selected_strategy", "reason", "review_status"])
    writer.writerow(
        [
            record.recommendation.status,
            record.recommendation.selected_algorithm or "",
            record.recommendation.selected_strategy or "",
            record.recommendation.reason,
            record.review_status,
        ]
    )

    return buf.getvalue()


def export_experiment_json(record: ExperimentRecord) -> str:
    return json.dumps(record.model_dump(), indent=2)
