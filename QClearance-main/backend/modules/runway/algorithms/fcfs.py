"""FCFS strict arrival/readiness-order baseline sequencer.

Intentionally ignores priority scores so FCFS remains a pure arrival-order
baseline. Shares the same runway constraints and validator as all other methods.
"""

from __future__ import annotations

import time
from typing import Any

from backend.models.runway import (
    AlgorithmResult,
    PriorityResult,
    RunwayConfig,
    TrafficInstance,
)
from backend.modules.runway.algorithms.base import finalize_algorithm_result
from backend.modules.runway.schedule_decoder import decode_permutation


def solve(
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig | None = None,
    algorithm_config: dict[str, Any] | None = None,
) -> AlgorithmResult:
    rwy = runway_config or traffic_instance.runway_config
    t0 = time.perf_counter()

    aircraft_by_id = {ac.aircraft_id: ac for ac in traffic_instance.aircraft}
    # Strict FCFS: sort by readiness_time_min, then aircraft_id (ignores priority score).
    fcfs_order = [
        ac.aircraft_id
        for ac in sorted(
            traffic_instance.aircraft,
            key=lambda a: (a.readiness_time_min, a.aircraft_id),
        )
    ]

    assignments, unscheduled = decode_permutation(fcfs_order, aircraft_by_id, rwy)
    runtime_ms = (time.perf_counter() - t0) * 1000.0

    note = ""
    if rwy.runway_status() == "BLOCKED":
        note = "Runway is completely unavailable across the planning horizon."
    elif unscheduled:
        note = (
            f"Incomplete FCFS schedule: {len(unscheduled)} aircraft could not fit "
            f"within horizon/closures ({', '.join(unscheduled)})."
        )
    else:
        note = "Strict readiness-order baseline (priority scores intentionally ignored)."

    return finalize_algorithm_result(
        algorithm="FCFS",
        strategy="strict_arrival_order",
        display_name="FCFS Baseline",
        traffic_instance=traffic_instance,
        priority_map=priority_map,
        assignments=assignments,
        runtime_ms=runtime_ms,
        seed=None,
        parameters={
            "strategy": "strict_arrival_order",
            "tie_break": ["readiness_time_min", "aircraft_id"],
            "uses_priority_score": False,
        },
        unscheduled_aircraft=unscheduled,
        status_note=note,
        recommended_assignments_source="raw" if not unscheduled else "none",
    )
