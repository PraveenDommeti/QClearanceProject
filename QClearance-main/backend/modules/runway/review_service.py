"""Human-in-the-loop review service with independent schedule revalidation."""

from __future__ import annotations

import uuid
from pathlib import Path

from backend.models.runway import (
    ExperimentRecord,
    ReviewRecord,
    ReviewStatus,
    ReviewSubmitRequest,
    ScheduleAssignment,
)
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.metrics import evaluate_schedule_metrics
from backend.modules.runway.run_store import get_experiment, list_reviews, save_review


def submit_review(
    run_id: str,
    payload: ReviewSubmitRequest,
    db_path: Path | str | None = None,
) -> ReviewRecord:
    record: ExperimentRecord | None = get_experiment(run_id, db_path=db_path)
    if record is None:
        raise KeyError(f"Experiment run '{run_id}' not found.")

    priority_map = {p.aircraft_id: p for p in record.priority_results}
    ac_by_id = {a.aircraft_id: a for a in record.traffic_instance.aircraft}

    def recompute_delays(items: list[ScheduleAssignment]) -> list[ScheduleAssignment]:
        out: list[ScheduleAssignment] = []
        for a in items:
            ac = ac_by_id.get(a.aircraft_id)
            delay = a.landing_time_min - ac.readiness_time_min if ac else a.delay_min
            tard = (
                max(0, a.landing_time_min - ac.target_landing_time_min)
                if ac and ac.target_landing_time_min is not None
                else None
            )
            out.append(
                ScheduleAssignment(
                    aircraft_id=a.aircraft_id,
                    landing_time_min=a.landing_time_min,
                    delay_min=delay,
                    tardiness_min=tard,
                )
            )
        return sorted(out, key=lambda item: (item.landing_time_min, item.aircraft_id))

    if payload.action == "MODIFY":
        if not payload.modified_assignments:
            raise ValueError("modified_assignments is required when action is 'MODIFY'.")
        normalized = recompute_delays(payload.modified_assignments)
        validation = check_feasibility(
            record.traffic_instance, normalized, record.traffic_instance.runway_config
        )
        metrics = evaluate_schedule_metrics(
            record.traffic_instance, priority_map, normalized, validation
        )
        status: ReviewStatus = "MODIFIED_PENDING_REVALIDATION"
        review = ReviewRecord(
            review_id=f"rev-{uuid.uuid4().hex[:10]}",
            run_id=run_id,
            reviewer=payload.reviewer.strip(),
            action="MODIFY",
            status=status,
            comments=payload.comments,
            modified_assignments=normalized,
            validation=validation,
            metrics=metrics,
        )
        save_review(review, db_path=db_path)
        return review

    if payload.action == "APPROVE":
        # If modified assignments are supplied during approval, validate them strictly.
        if payload.modified_assignments is not None:
            candidate = recompute_delays(payload.modified_assignments)
        elif record.latest_review and record.latest_review.modified_assignments is not None:
            candidate = recompute_delays(record.latest_review.modified_assignments)
        else:
            candidate = record.recommendation.assignments

        validation = check_feasibility(
            record.traffic_instance, candidate, record.traffic_instance.runway_config
        )
        if not validation.is_feasible:
            raise ValueError(
                f"Cannot approve an infeasible schedule ({validation.total_violations} violation(s)): "
                + "; ".join(validation.validation_errors[:3])
            )
        metrics = evaluate_schedule_metrics(
            record.traffic_instance, priority_map, candidate, validation
        )
        review = ReviewRecord(
            review_id=f"rev-{uuid.uuid4().hex[:10]}",
            run_id=run_id,
            reviewer=payload.reviewer.strip(),
            action="APPROVE",
            status="APPROVED",
            comments=payload.comments,
            modified_assignments=candidate if payload.modified_assignments is not None else (
                record.latest_review.modified_assignments if record.latest_review else None
            ),
            validation=validation,
            metrics=metrics,
        )
        save_review(review, db_path=db_path)
        return review

    # REJECT
    review = ReviewRecord(
        review_id=f"rev-{uuid.uuid4().hex[:10]}",
        run_id=run_id,
        reviewer=payload.reviewer.strip(),
        action="REJECT",
        status="REJECTED",
        comments=payload.comments,
    )
    save_review(review, db_path=db_path)
    return review


def get_review_state(run_id: str, db_path: Path | str | None = None) -> dict:
    record = get_experiment(run_id, db_path=db_path)
    if record is None:
        raise KeyError(f"Experiment run '{run_id}' not found.")
    history = list_reviews(run_id, db_path=db_path)
    return {
        "run_id": run_id,
        "status": record.review_status,
        "latest_review": history[0].model_dump() if history else None,
        "history": [item.model_dump() for item in history],
        "operational_warning": record.disclaimer,
    }
