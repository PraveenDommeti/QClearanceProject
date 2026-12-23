"""Single shared hard-constraint feasibility validator for Phase-II runway schedules.

Used independently by FCFS, Greedy, GA, QUBO, manual human edits, and final
approval. Never trusts feasibility flags reported by any solver.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from backend.models.runway import (
    FeasibilityReport,
    RunwayConfig,
    ScheduleAssignment,
    TrafficInstance,
)


def check_feasibility(
    traffic_instance: TrafficInstance,
    assignments: list[ScheduleAssignment],
    runway_config: RunwayConfig | None = None,
) -> FeasibilityReport:
    """Validate all hard constraints independently."""
    rwy = runway_config or traffic_instance.runway_config
    aircraft_by_id = {ac.aircraft_id: ac for ac in traffic_instance.aircraft}
    expected_ids = set(aircraft_by_id.keys())

    id_counts = Counter(a.aircraft_id for a in assignments)
    missing = sorted(expected_ids - set(id_counts.keys()))
    duplicates = sorted(aid for aid, cnt in id_counts.items() if cnt > 1)
    unknown = sorted(aid for aid in id_counts.keys() if aid not in expected_ids)

    readiness_violations: list[dict[str, Any]] = []
    horizon_violations: list[dict[str, Any]] = []
    closure_violations: list[dict[str, Any]] = []
    separation_violations: list[dict[str, Any]] = []
    same_slot_violations: list[dict[str, Any]] = []
    errors: list[str] = []

    if missing:
        errors.append(f"Missing aircraft assignment(s): {', '.join(missing)}")
    if duplicates:
        errors.append(f"Duplicate aircraft assignment(s): {', '.join(duplicates)}")
    if unknown:
        errors.append(f"Unknown aircraft ID(s) in schedule: {', '.join(unknown)}")

    known_assignments: list[ScheduleAssignment] = []
    for a in assignments:
        ac = aircraft_by_id.get(a.aircraft_id)
        if ac is None:
            continue
        known_assignments.append(a)
        t = a.landing_time_min

        if t < ac.readiness_time_min:
            readiness_violations.append(
                {
                    "aircraft_id": a.aircraft_id,
                    "landing_time_min": t,
                    "readiness_time_min": ac.readiness_time_min,
                    "deficit_min": ac.readiness_time_min - t,
                }
            )
            errors.append(
                f"{a.aircraft_id} scheduled at T+{t} before readiness T+{ac.readiness_time_min}."
            )

        if t < rwy.horizon_start_min or t > rwy.horizon_end_min:
            horizon_violations.append(
                {
                    "aircraft_id": a.aircraft_id,
                    "landing_time_min": t,
                    "horizon": [rwy.horizon_start_min, rwy.horizon_end_min],
                }
            )
            errors.append(
                f"{a.aircraft_id} scheduled at T+{t} outside horizon [{rwy.horizon_start_min}, {rwy.horizon_end_min}]."
            )
        elif rwy.time_step_min > 1 and (t - rwy.horizon_start_min) % rwy.time_step_min != 0:
            horizon_violations.append(
                {
                    "aircraft_id": a.aircraft_id,
                    "landing_time_min": t,
                    "time_step_min": rwy.time_step_min,
                    "reason": "Off configured time-step grid",
                }
            )
            errors.append(
                f"{a.aircraft_id} scheduled at T+{t} misaligned with time_step_min={rwy.time_step_min}."
            )

        if rwy.is_minute_closed(t):
            matched_intervals = [
                {"start_min": iv.start_min, "end_min": iv.end_min, "reason": iv.reason}
                for iv in rwy.closed_intervals
                if iv.start_min <= t <= iv.end_min
            ]
            closure_violations.append(
                {
                    "aircraft_id": a.aircraft_id,
                    "landing_time_min": t,
                    "intervals": matched_intervals,
                }
            )
            errors.append(f"{a.aircraft_id} scheduled at T+{t} during a runway closure interval.")

    # Check every pair (handles both uniform symmetric and pair-dependent separation matrices)
    ordered = sorted(known_assignments, key=lambda item: (item.landing_time_min, item.aircraft_id))
    for i in range(len(ordered)):
        lead = ordered[i]
        lead_ac = aircraft_by_id[lead.aircraft_id]
        for j in range(i + 1, len(ordered)):
            trail = ordered[j]
            if lead.aircraft_id == trail.aircraft_id:
                continue
            trail_ac = aircraft_by_id[trail.aircraft_id]
            gap = trail.landing_time_min - lead.landing_time_min
            req_sep = rwy.required_separation(
                lead_ac.effective_separation_class(),
                trail_ac.effective_separation_class(),
            )
            if gap == 0:
                same_slot_violations.append(
                    {
                        "lead_aircraft_id": lead.aircraft_id,
                        "trail_aircraft_id": trail.aircraft_id,
                        "landing_time_min": lead.landing_time_min,
                    }
                )
                errors.append(
                    f"Simultaneous slot collision at T+{lead.landing_time_min} between {lead.aircraft_id} and {trail.aircraft_id}."
                )
            if gap < req_sep:
                separation_violations.append(
                    {
                        "lead_aircraft_id": lead.aircraft_id,
                        "trail_aircraft_id": trail.aircraft_id,
                        "lead_time_min": lead.landing_time_min,
                        "trail_time_min": trail.landing_time_min,
                        "actual_gap_min": gap,
                        "required_separation_min": req_sep,
                    }
                )
                errors.append(
                    f"Separation violation between {lead.aircraft_id} (T+{lead.landing_time_min}) and "
                    f"{trail.aircraft_id} (T+{trail.landing_time_min}): gap {gap}m < required {req_sep}m."
                )

    total = (
        len(missing)
        + len(duplicates)
        + len(unknown)
        + len(readiness_violations)
        + len(horizon_violations)
        + len(closure_violations)
        + len(same_slot_violations)
        + len(separation_violations)
    )

    return FeasibilityReport(
        is_feasible=(total == 0),
        missing_aircraft=missing,
        duplicate_aircraft=duplicates,
        unknown_aircraft=unknown,
        readiness_violations=readiness_violations,
        separation_violations=separation_violations,
        closure_violations=closure_violations,
        horizon_violations=horizon_violations,
        same_slot_violations=same_slot_violations,
        total_violations=total,
        validation_errors=errors,
    )
