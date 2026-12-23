"""Common performance evaluator for all Phase-II runway sequencing methods.

Computes identical metric definitions strictly from the returned schedule
assignments and shared FeasibilityReport — never from solver energy or fitness.
"""

from __future__ import annotations

from backend.models.runway import (
    FeasibilityReport,
    PriorityResult,
    ScheduleAssignment,
    ScheduleMetrics,
    TrafficInstance,
)


def evaluate_schedule_metrics(
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    assignments: list[ScheduleAssignment],
    validation: FeasibilityReport,
) -> ScheduleMetrics:
    aircraft_by_id = {ac.aircraft_id: ac for ac in traffic_instance.aircraft}
    known_rows = [a for a in assignments if a.aircraft_id in aircraft_by_id]

    waiting_delays: list[float] = []
    weighted_delay = 0.0
    emergency_delays: list[float] = []
    tardiness_values: list[float] = []
    has_target = any(ac.target_landing_time_min is not None for ac in traffic_instance.aircraft)

    for a in known_rows:
        ac = aircraft_by_id[a.aircraft_id]
        pr = priority_map[a.aircraft_id]
        wait = float(a.landing_time_min - ac.readiness_time_min)
        waiting_delays.append(wait)
        weighted_delay += pr.priority_weight * wait
        if pr.is_emergency:
            emergency_delays.append(wait)
        if ac.target_landing_time_min is not None:
            tardiness_values.append(float(max(0, a.landing_time_min - ac.target_landing_time_min)))

    total_wait = sum(waiting_delays)
    avg_wait = (total_wait / len(waiting_delays)) if waiting_delays else 0.0
    max_wait = max(waiting_delays) if waiting_delays else 0.0

    # Emergency count is defined over all aircraft in the traffic instance
    emergency_total = sum(1 for pr in priority_map.values() if pr.is_emergency)
    emerg_mean = (sum(emergency_delays) / len(emergency_delays)) if emergency_delays else None
    emerg_max = max(emergency_delays) if emergency_delays else None

    # Priority order compliance:
    # Over all pairs (i, j) where one aircraft has strictly higher priority_score,
    # count pairs where the higher-priority aircraft lands strictly earlier.
    ordered = sorted(known_rows, key=lambda a: (a.landing_time_min, a.aircraft_id))
    strict_pairs = 0
    inversions = 0
    for i in range(len(ordered)):
        p_i = priority_map[ordered[i].aircraft_id].priority_score
        t_i = ordered[i].landing_time_min
        for j in range(i + 1, len(ordered)):
            p_j = priority_map[ordered[j].aircraft_id].priority_score
            t_j = ordered[j].landing_time_min
            if abs(p_i - p_j) <= 1e-9:
                continue
            strict_pairs += 1
            if p_i < p_j or (t_i == t_j):
                inversions += 1
    compliance = (
        round(((strict_pairs - inversions) / strict_pairs) * 100.0, 2)
        if strict_pairs > 0
        else 100.0
    )

    if ordered:
        first_t = ordered[0].landing_time_min
        last_t = ordered[-1].landing_time_min
        makespan = float(last_t - first_t)
    else:
        last_t = None
        makespan = 0.0

    violation_counts = {
        "missing": len(validation.missing_aircraft),
        "duplicate": len(validation.duplicate_aircraft),
        "unknown": len(validation.unknown_aircraft),
        "readiness": len(validation.readiness_violations),
        "separation": len(validation.separation_violations),
        "closure": len(validation.closure_violations),
        "horizon": len(validation.horizon_violations),
        "same_slot": len(validation.same_slot_violations),
    }

    return ScheduleMetrics(
        feasible=validation.is_feasible,
        total_waiting_delay_min=round(total_wait, 3),
        average_waiting_delay_min=round(avg_wait, 3),
        max_waiting_delay_min=round(max_wait, 3),
        weighted_total_delay=round(weighted_delay, 3),
        emergency_count=emergency_total,
        emergency_delay_min=round(emerg_mean, 3) if emerg_mean is not None else None,
        emergency_max_delay_min=round(emerg_max, 3) if emerg_max is not None else None,
        priority_order_compliance_pct=compliance,
        priority_inversions=inversions,
        makespan_min=round(makespan, 3),
        last_landing_min=last_t,
        total_tardiness_min=round(sum(tardiness_values), 3) if has_target else None,
        constraint_violation_count=validation.total_violations,
        violation_counts_by_type=violation_counts,
    )
