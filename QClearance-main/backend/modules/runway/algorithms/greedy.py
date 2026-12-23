"""Greedy runway sequencing family supporting two documented strategies:

1. `priority_first` (default):
   At each step, pick among unscheduled aircraft ready by the earliest
   available runway time (or advance to earliest remaining readiness),
   choosing highest common `priority_score`, tie-broken by
   `(readiness_time_min, aircraft_id)`.
2. `incremental_cost`:
   Evaluate every unscheduled aircraft at its earliest feasible landing slot
   and select the candidate producing the smallest incremental weighted-delay
   cost `priority_weight * (slot - readiness_time_min)`, tie-broken by
   earlier slot, higher `priority_score`, and `aircraft_id`.
"""

from __future__ import annotations

import time
from typing import Any

from backend.models.runway import (
    AlgorithmResult,
    AircraftInput,
    PriorityResult,
    RunwayConfig,
    ScheduleAssignment,
    TrafficInstance,
)
from backend.modules.runway.algorithms.base import finalize_algorithm_result
from backend.modules.runway.schedule_decoder import earliest_feasible_slot, make_assignment


def solve(
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig | None = None,
    algorithm_config: dict[str, Any] | None = None,
) -> AlgorithmResult:
    cfg = algorithm_config or {}
    strategy = str(cfg.get("strategy", "priority_first"))
    if strategy not in ("priority_first", "incremental_cost"):
        raise ValueError(
            f"Unsupported Greedy strategy '{strategy}'. Expected 'priority_first' or 'incremental_cost'."
        )

    rwy = runway_config or traffic_instance.runway_config
    t0 = time.perf_counter()

    allowed = rwy.allowed_slots()
    remaining: dict[str, AircraftInput] = {ac.aircraft_id: ac for ac in traffic_instance.aircraft}
    placed: list[tuple[AircraftInput, int]] = []
    assignments: list[ScheduleAssignment] = []
    unscheduled: list[str] = []

    if not allowed:
        unscheduled = sorted(remaining.keys())
        remaining.clear()

    while remaining:
        if strategy == "priority_first":
            # Compute earliest feasible slot for each remaining aircraft
            candidate_slots: dict[str, int | None] = {
                aid: earliest_feasible_slot(ac, placed, rwy, allowed)
                for aid, ac in remaining.items()
            }
            schedulable = {aid: t for aid, t in candidate_slots.items() if t is not None}
            if not schedulable:
                unscheduled.extend(sorted(remaining.keys()))
                break

            # Earliest decision time considering currently available open slot and readiness
            t_ref = min(schedulable.values())
            eligible = [
                aid
                for aid in schedulable
                if remaining[aid].readiness_time_min <= t_ref
            ]
            if not eligible:
                # Fallback safety: use aircraft achieving t_ref
                eligible = [aid for aid, t in schedulable.items() if t == t_ref]

            chosen_id = min(
                eligible,
                key=lambda aid: (
                    -priority_map[aid].priority_score,
                    remaining[aid].readiness_time_min,
                    aid,
                ),
            )
            chosen_slot = schedulable[chosen_id]
        else:
            # incremental_cost strategy: restrict to aircraft eligible by the earliest
            # schedulable runway slot so late arrivals cannot jump ahead and delay
            # earlier ready flights.
            candidate_slots = {
                aid: earliest_feasible_slot(ac, placed, rwy, allowed)
                for aid, ac in remaining.items()
            }
            unfit = [aid for aid, t in candidate_slots.items() if t is None]
            for aid in unfit:
                unscheduled.append(aid)
                remaining.pop(aid, None)

            schedulable = {aid: t for aid, t in candidate_slots.items() if t is not None}
            if not schedulable:
                break

            t_ref = min(schedulable.values())
            eligible = [
                aid
                for aid in schedulable
                if remaining[aid].readiness_time_min <= t_ref
            ]
            if not eligible:
                eligible = [aid for aid, t in schedulable.items() if t == t_ref]

            # Evaluate incremental weighted delay if placed at the earliest feasible
            # slot vs opportunity cost of delaying other eligible flights by one separation step.
            best_key: tuple[float, float, int, float, str] | None = None
            chosen_id = ""
            chosen_slot = -1
            for aid in eligible:
                ac = remaining[aid]
                slot = schedulable[aid]
                wait = slot - ac.readiness_time_min
                self_cost = priority_map[aid].priority_weight * float(wait)
                # Opportunity cost imposed on other eligible flights pushed back past `slot`
                opp_cost = sum(
                    priority_map[other_id].priority_weight
                    * float(
                        rwy.required_separation(
                            ac.effective_separation_class(),
                            remaining[other_id].effective_separation_class(),
                        )
                    )
                    for other_id in eligible
                    if other_id != aid
                )
                total_inc_cost = self_cost + opp_cost
                key = (total_inc_cost, self_cost, slot, -priority_map[aid].priority_score, aid)
                if best_key is None or key < best_key:
                    best_key = key
                    chosen_id = aid
                    chosen_slot = slot

        chosen_ac = remaining.pop(chosen_id)
        placed.append((chosen_ac, chosen_slot))
        assignments.append(make_assignment(chosen_ac, chosen_slot))

    assignments.sort(key=lambda a: (a.landing_time_min, a.aircraft_id))
    runtime_ms = (time.perf_counter() - t0) * 1000.0

    label = (
        "Greedy (Priority-First)"
        if strategy == "priority_first"
        else "Greedy (Incremental-Cost)"
    )
    if rwy.runway_status() == "BLOCKED":
        note = "Runway is completely unavailable across the planning horizon."
    elif unscheduled:
        note = (
            f"Incomplete {label} schedule: {len(unscheduled)} aircraft could not fit "
            f"within horizon/closures ({', '.join(sorted(set(unscheduled)))})."
        )
    else:
        note = (
            "Selects highest-priority eligible flight at each decision slot."
            if strategy == "priority_first"
            else "Selects feasible candidate minimizing incremental weighted waiting delay."
        )

    return finalize_algorithm_result(
        algorithm="GREEDY",
        strategy=strategy,
        display_name=label,
        traffic_instance=traffic_instance,
        priority_map=priority_map,
        assignments=assignments,
        runtime_ms=runtime_ms,
        seed=None,
        parameters={
            "strategy": strategy,
            "uses_priority_score": True,
            "tie_break": (
                ["-priority_score", "readiness_time_min", "aircraft_id"]
                if strategy == "priority_first"
                else ["incremental_weighted_delay", "slot_time", "-priority_score", "aircraft_id"]
            ),
        },
        unscheduled_aircraft=sorted(set(unscheduled)),
        status_note=note,
        recommended_assignments_source="raw" if not unscheduled else "none",
    )
