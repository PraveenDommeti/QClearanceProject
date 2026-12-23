"""Shared feasibility-preserving schedule decoder for permutation-based methods."""

from __future__ import annotations

from backend.models.runway import AircraftInput, RunwayConfig, ScheduleAssignment


def earliest_feasible_slot(
    aircraft: AircraftInput,
    placed: list[tuple[AircraftInput, int]],
    runway_config: RunwayConfig,
    allowed_slots: list[int] | None = None,
) -> int | None:
    """Return the earliest admissible slot >= readiness respecting closures and separation."""
    slots = allowed_slots if allowed_slots is not None else runway_config.allowed_slots()
    if not slots:
        return None

    min_t = aircraft.readiness_time_min
    ac_cls = aircraft.effective_separation_class()
    for prev_ac, prev_t in placed:
        req = runway_config.required_separation(prev_ac.effective_separation_class(), ac_cls)
        candidate_min = prev_t + req
        if candidate_min > min_t:
            min_t = candidate_min

    for t in slots:
        if t < min_t:
            continue
        # Verify against every already-placed aircraft in case of asymmetric matrix
        conflict = False
        for prev_ac, prev_t in placed:
            if t >= prev_t:
                req = runway_config.required_separation(prev_ac.effective_separation_class(), ac_cls)
                if t - prev_t < req:
                    conflict = True
                    break
            else:
                req = runway_config.required_separation(ac_cls, prev_ac.effective_separation_class())
                if prev_t - t < req:
                    conflict = True
                    break
        if not conflict:
            return t
    return None


def make_assignment(aircraft: AircraftInput, landing_time_min: int) -> ScheduleAssignment:
    delay = landing_time_min - aircraft.readiness_time_min
    tardiness = (
        max(0, landing_time_min - aircraft.target_landing_time_min)
        if aircraft.target_landing_time_min is not None
        else None
    )
    return ScheduleAssignment(
        aircraft_id=aircraft.aircraft_id,
        landing_time_min=int(landing_time_min),
        delay_min=int(delay),
        tardiness_min=tardiness,
    )


def decode_permutation(
    order: list[str],
    aircraft_by_id: dict[str, AircraftInput],
    runway_config: RunwayConfig,
) -> tuple[list[ScheduleAssignment], list[str]]:
    """Decode an aircraft-ID permutation into earliest-feasible chronological assignments.

    Never silently drops aircraft: any aircraft without an admissible slot is
    returned in ``unscheduled``.
    """
    allowed = runway_config.allowed_slots()
    placed: list[tuple[AircraftInput, int]] = []
    assignments: list[ScheduleAssignment] = []
    unscheduled: list[str] = []

    for aid in order:
        ac = aircraft_by_id[aid]
        slot = earliest_feasible_slot(ac, placed, runway_config, allowed)
        if slot is None:
            unscheduled.append(aid)
            continue
        placed.append((ac, slot))
        assignments.append(make_assignment(ac, slot))

    assignments.sort(key=lambda a: (a.landing_time_min, a.aircraft_id))
    return assignments, unscheduled
