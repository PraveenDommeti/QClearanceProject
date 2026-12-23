"""Common interface and result finalization helper for sequencing algorithms."""

from __future__ import annotations

import time
from typing import Any, Literal

from backend.models.runway import (
    AlgorithmResult,
    PriorityResult,
    QUBOStateDetail,
    ScheduleAssignment,
    TrafficInstance,
)
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.metrics import evaluate_schedule_metrics


def finalize_algorithm_result(
    *,
    algorithm: str,
    strategy: str,
    display_name: str,
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    assignments: list[ScheduleAssignment],
    runtime_ms: float,
    seed: int | None = None,
    parameters: dict[str, Any] | None = None,
    unscheduled_aircraft: list[str] | None = None,
    status_note: str = "",
    recommended_assignments_source: Literal["raw", "best_feasible_sa", "none"] = "raw",
    fallback_used: bool = False,
    convergence_history: list[dict[str, float | int]] | None = None,
    ga_best_raw_fitness: float | None = None,
    ga_best_feasible_fitness: float | None = None,
    raw_lowest_energy_state: list[ScheduleAssignment] | None = None,
    raw_state_feasible: bool | None = None,
    best_feasible_state: list[ScheduleAssignment] | None = None,
    qubo_details: QUBOStateDetail | None = None,
) -> AlgorithmResult:
    """Validate and score any raw algorithm schedule via the single shared checker."""
    t_val_start = time.perf_counter()
    validation = check_feasibility(traffic_instance, assignments, traffic_instance.runway_config)
    validation_ms = (time.perf_counter() - t_val_start) * 1000.0

    metrics = evaluate_schedule_metrics(traffic_instance, priority_map, assignments, validation)
    ordered = sorted(assignments, key=lambda a: (a.landing_time_min, a.aircraft_id))
    sequence = [a.aircraft_id for a in ordered]

    return AlgorithmResult(
        algorithm=algorithm,
        strategy=strategy,
        display_name=display_name,
        assignments=ordered,
        raw_sequence=sequence,
        raw_feasible=validation.is_feasible if raw_state_feasible is None else raw_state_feasible,
        recommended_assignments_source=recommended_assignments_source,
        validation=validation,
        validation_errors=validation.validation_errors,
        metrics=metrics,
        runtime_ms=round(runtime_ms, 3),
        validation_ms=round(validation_ms, 3),
        seed=seed,
        parameters=parameters or {},
        unscheduled_aircraft=unscheduled_aircraft or [],
        status_note=status_note,
        fallback_used=fallback_used,
        convergence_history=convergence_history,
        ga_best_raw_fitness=ga_best_raw_fitness,
        ga_best_feasible_fitness=ga_best_feasible_fitness,
        raw_lowest_energy_state=raw_lowest_energy_state,
        raw_state_feasible=raw_state_feasible,
        best_feasible_state=best_feasible_state,
        qubo_details=qubo_details,
    )
