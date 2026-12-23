"""Time-indexed QUBO formulation and custom classical Simulated Annealing solver.

Model:
  Binary decision variable x[i, t] = 1 iff aircraft i is assigned landing slot t.
  Admissible variables ONLY: t in allowed_slots AND t >= readiness_time_min[i].

  Objective:
    J = sum_{i, t} priority_weight[i] * (t - readiness_time_min[i]) * x[i, t]

  Assignment penalty:
    P_assign = A * sum_i (sum_t x[i, t] - 1)^2

  Separation penalty:
    P_sep = B * sum_{incompatible ((i,t), (j,u)), i < j} x[i, t] * x[j, u]
    (includes simultaneous t == u and asymmetric/symmetric separation gaps)

  Total QUBO energy:
    E(x) = J + P_assign + P_sep

Solver disclaimer:
  Uses a transparent custom classical Simulated Annealing implementation.
  Does NOT claim D-Wave Ocean or quantum hardware execution.
  Raw lowest-energy state and best feasible SA state are ALWAYS reported
  separately — an infeasible raw state is NEVER disguised by substituting FCFS.
"""

from __future__ import annotations

import math
import random
import time
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from backend.models.runway import (
    AlgorithmResult,
    AircraftInput,
    PriorityResult,
    QUBOStateDetail,
    RunwayConfig,
    ScheduleAssignment,
    TrafficInstance,
)
from backend.modules.runway.algorithms.base import finalize_algorithm_result
from backend.modules.runway.config_loader import load_runway_defaults
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.schedule_decoder import decode_permutation, make_assignment


@dataclass
class QUBOProblem:
    aircraft: list[AircraftInput]
    variables: list[tuple[int, int]]  # u -> (ac_idx, slot_t)
    ac_vars: list[list[int]]  # ac_idx -> list of variable indices u
    var_by_ac_slot: list[dict[int, int]]  # ac_idx -> {slot_t: u}
    linear_j: list[float]  # u -> J_u
    penalty_a: float
    penalty_b: float
    constant_offset: float
    reference_bound_j: float | None
    runway_config: RunwayConfig


def _are_incompatible(
    ac_i: AircraftInput,
    t: int,
    ac_j: AircraftInput,
    u: int,
    runway_config: RunwayConfig,
) -> bool:
    if t == u:
        return True
    if t < u:
        req = runway_config.required_separation(
            ac_i.effective_separation_class(),
            ac_j.effective_separation_class(),
        )
        return (u - t) < req
    req = runway_config.required_separation(
        ac_j.effective_separation_class(),
        ac_i.effective_separation_class(),
    )
    return (t - u) < req


def compute_internal_reference_bound(
    aircraft: list[AircraftInput],
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig,
) -> float:
    """Compute an internal reference weighted-delay bound solely inside QUBO.

    Uses an internal arrival-order placement without reading any external
    algorithm result; falls back to worst-case horizon bound if unschedulable.
    """
    ac_by_id = {ac.aircraft_id: ac for ac in aircraft}
    order = [ac.aircraft_id for ac in sorted(aircraft, key=lambda a: (a.readiness_time_min, a.aircraft_id))]
    assignments, unscheduled = decode_permutation(order, ac_by_id, runway_config)
    if not unscheduled and len(assignments) == len(aircraft):
        return sum(
            priority_map[a.aircraft_id].priority_weight * (a.landing_time_min - ac_by_id[a.aircraft_id].readiness_time_min)
            for a in assignments
        )
    allowed = runway_config.allowed_slots()
    max_slot = allowed[-1] if allowed else runway_config.horizon_end_min
    return sum(
        priority_map[ac.aircraft_id].priority_weight * max(0, max_slot - ac.readiness_time_min)
        for ac in aircraft
    )


def build_qubo_problem(
    aircraft: list[AircraftInput],
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig,
    penalty_mode: str = "adaptive",
    fixed_penalty_a: float = 50.0,
    fixed_penalty_b: float = 50.0,
    adaptive_margin: float = 5.0,
    adaptive_min_penalty: float = 50.0,
) -> QUBOProblem:
    allowed = runway_config.allowed_slots()
    variables: list[tuple[int, int]] = []
    ac_vars: list[list[int]] = [[] for _ in aircraft]
    var_by_ac_slot: list[dict[int, int]] = [{} for _ in aircraft]
    linear_j: list[float] = []

    for i, ac in enumerate(aircraft):
        w_i = priority_map[ac.aircraft_id].priority_weight
        for t in allowed:
            if t < ac.readiness_time_min:
                continue
            u = len(variables)
            variables.append((i, t))
            ac_vars[i].append(u)
            var_by_ac_slot[i][t] = u
            linear_j.append(w_i * float(t - ac.readiness_time_min))

    ref_bound: float | None = None
    if penalty_mode == "fixed":
        pen_a = float(fixed_penalty_a)
        pen_b = float(fixed_penalty_b)
    else:
        ref_bound = compute_internal_reference_bound(aircraft, priority_map, runway_config)
        adaptive_val = max(float(adaptive_min_penalty), math.ceil(ref_bound) + float(adaptive_margin))
        pen_a = adaptive_val
        pen_b = adaptive_val

    constant_offset = pen_a * float(len(aircraft))
    return QUBOProblem(
        aircraft=aircraft,
        variables=variables,
        ac_vars=ac_vars,
        var_by_ac_slot=var_by_ac_slot,
        linear_j=linear_j,
        penalty_a=pen_a,
        penalty_b=pen_b,
        constant_offset=constant_offset,
        reference_bound_j=round(ref_bound, 3) if ref_bound is not None else None,
        runway_config=runway_config,
    )


def build_qubo_matrix(problem: QUBOProblem) -> tuple[dict[tuple[int, int], float], float]:
    """Construct the exact upper-triangular QUBO dict Q[(u, v)] (u <= v) + offset.

    Satisfies:
        offset + sum_{(u, v) in Q} Q[(u, v)] * x[u] * x[v] == direct_energy(x)
    """
    Q: dict[tuple[int, int], float] = {}

    def add(u: int, v: int, val: float) -> None:
        if abs(val) <= 1e-12:
            return
        key = (u, v) if u <= v else (v, u)
        Q[key] = Q.get(key, 0.0) + val

    # 1. Objective diagonal J_u
    for u, j_cost in enumerate(problem.linear_j):
        add(u, u, j_cost)

    # 2. Assignment penalty A * sum_i (sum_t x[i,t] - 1)^2
    #    = A*N + sum_{u in V_i} (-A)*x_u + sum_{u<v in V_i} (2A)*x_u*x_v
    pen_a = problem.penalty_a
    for vars_i in problem.ac_vars:
        m = len(vars_i)
        for idx_1 in range(m):
            u = vars_i[idx_1]
            add(u, u, -pen_a)
            for idx_2 in range(idx_1 + 1, m):
                v = vars_i[idx_2]
                add(u, v, 2.0 * pen_a)

    # 3. Separation penalty B * sum_{incompatible ((i,t),(j,u)), i<j} x[i,t] * x[j,u]
    pen_b = problem.penalty_b
    n = len(problem.aircraft)
    for i in range(n):
        ac_i = problem.aircraft[i]
        for u in problem.ac_vars[i]:
            _, t = problem.variables[u]
            for j in range(i + 1, n):
                ac_j = problem.aircraft[j]
                for v in problem.ac_vars[j]:
                    _, t2 = problem.variables[v]
                    if _are_incompatible(ac_i, t, ac_j, t2, problem.runway_config):
                        add(u, v, pen_b)

    return Q, problem.constant_offset


def evaluate_qubo_matrix_energy(
    Q: dict[tuple[int, int], float],
    offset: float,
    state: list[int],
) -> float:
    energy = offset
    for (u, v), coeff in Q.items():
        if state[u] and state[v]:
            energy += coeff
    return energy


def compute_direct_energy(
    state: list[int],
    problem: QUBOProblem,
) -> float:
    """Direct algebraic evaluation of E(x) = J + P_assign + P_sep for verification."""
    j_sum = 0.0
    counts = [0] * len(problem.aircraft)
    active: list[tuple[int, int]] = []

    for u, bit in enumerate(state):
        if bit:
            ac_idx, slot_t = problem.variables[u]
            j_sum += problem.linear_j[u]
            counts[ac_idx] += 1
            active.append((ac_idx, slot_t))

    p_assign = problem.penalty_a * sum((c - 1) ** 2 for c in counts)

    conflict_pairs = 0
    for idx_1 in range(len(active)):
        i, t = active[idx_1]
        for idx_2 in range(idx_1 + 1, len(active)):
            j, u_t = active[idx_2]
            if i == j:
                continue
            if _are_incompatible(
                problem.aircraft[i], t, problem.aircraft[j], u_t, problem.runway_config
            ):
                conflict_pairs += 1
    p_sep = problem.penalty_b * float(conflict_pairs)

    return j_sum + p_assign + p_sep


def _decode_raw_bitstring(
    state: list[int],
    problem: QUBOProblem,
) -> tuple[list[ScheduleAssignment], list[str], dict[str, list[int]]]:
    """Decode raw binary bitstring WITHOUT hiding missing or duplicate assignments."""
    chosen_slots: dict[int, list[int]] = defaultdict(list)
    for u, bit in enumerate(state):
        if bit:
            i, t = problem.variables[u]
            chosen_slots[i].append(t)

    assignments: list[ScheduleAssignment] = []
    unassigned: list[str] = []
    multiply_assigned: dict[str, list[int]] = {}

    for i, ac in enumerate(problem.aircraft):
        slots = sorted(chosen_slots.get(i, []))
        if not slots:
            unassigned.append(ac.aircraft_id)
            continue
        if len(slots) > 1:
            multiply_assigned[ac.aircraft_id] = slots
        for t in slots:
            assignments.append(make_assignment(ac, t))

    assignments.sort(key=lambda a: (a.landing_time_min, a.aircraft_id))
    return assignments, unassigned, multiply_assigned


def solve(
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig | None = None,
    algorithm_config: dict[str, Any] | None = None,
) -> AlgorithmResult:
    defaults = load_runway_defaults()["algorithms"]["qubo"]
    cfg = {**defaults, **(algorithm_config or {})}

    penalty_mode = str(cfg.get("penalty_mode", "adaptive"))
    if penalty_mode not in ("adaptive", "fixed"):
        raise ValueError(f"Unsupported QUBO penalty_mode '{penalty_mode}'. Use 'adaptive' or 'fixed'.")

    fixed_a = float(cfg.get("fixed_penalty_a", 50.0))
    fixed_b = float(cfg.get("fixed_penalty_b", 50.0))
    adaptive_margin = float(cfg.get("adaptive_margin", 5.0))
    adaptive_min_penalty = float(cfg.get("adaptive_min_penalty", 50.0))
    initial_temp = max(0.1, float(cfg.get("initial_temp", 80.0)))
    final_temp = max(0.01, float(cfg.get("final_temp", 0.2)))
    cooling_rate = min(0.9999, max(0.5, float(cfg.get("cooling_rate", 0.96))))
    num_reads = max(1, int(cfg.get("num_reads", 6)))
    sweeps_per_read = max(10, int(cfg.get("sweeps_per_read", 250)))
    seed = int(cfg.get("seed", traffic_instance.random_seed))

    rwy = runway_config or traffic_instance.runway_config
    t0 = time.perf_counter()

    aircraft = list(traffic_instance.aircraft)
    problem = build_qubo_problem(
        aircraft=aircraft,
        priority_map=priority_map,
        runway_config=rwy,
        penalty_mode=penalty_mode,
        fixed_penalty_a=fixed_a,
        fixed_penalty_b=fixed_b,
        adaptive_margin=adaptive_margin,
        adaptive_min_penalty=adaptive_min_penalty,
    )

    num_vars = len(problem.variables)
    n = len(aircraft)
    has_unassignable = any(len(vars_i) == 0 for vars_i in problem.ac_vars)

    if num_vars == 0 or has_unassignable:
        runtime_ms = (time.perf_counter() - t0) * 1000.0
        unsched = [ac.aircraft_id for i, ac in enumerate(aircraft) if len(problem.ac_vars[i]) == 0]
        empty_report = check_feasibility(traffic_instance, [], rwy)
        detail = QUBOStateDetail(
            num_variables=num_vars,
            penalty_mode="fixed" if penalty_mode == "fixed" else "adaptive",
            penalty_a=problem.penalty_a,
            penalty_b=problem.penalty_b,
            constant_offset=problem.constant_offset,
            reference_bound_j=problem.reference_bound_j,
            raw_lowest_energy=None,
            raw_lowest_energy_state=[],
            raw_state_feasible=False,
            raw_state_validation=empty_report,
            raw_unassigned_aircraft=unsched,
            best_feasible_energy=None,
            best_feasible_state=None,
            best_feasible_validation=None,
            solver_backend="custom_classical_sa",
            fallback_used=False,
            num_reads=0,
            sweeps_per_read=0,
            initial_temp=initial_temp,
            final_temp=final_temp,
            cooling_rate=cooling_rate,
        )
        note = (
            "Runway is completely unavailable across the planning horizon (no admissible QUBO variables)."
            if rwy.runway_status() == "BLOCKED"
            else f"Aircraft have zero admissible slots within horizon/closures: {', '.join(unsched)}."
        )
        return finalize_algorithm_result(
            algorithm="QUBO",
            strategy=f"qubo_{penalty_mode}_custom_classical_sa",
            display_name="QUBO (Classical SA)",
            traffic_instance=traffic_instance,
            priority_map=priority_map,
            assignments=[],
            runtime_ms=runtime_ms,
            seed=seed,
            parameters={
                "penalty_mode": penalty_mode,
                "penalty_a": problem.penalty_a,
                "penalty_b": problem.penalty_b,
                "num_variables": num_vars,
                "solver_backend": "custom_classical_sa",
                "seed": seed,
            },
            unscheduled_aircraft=unsched,
            status_note=note,
            recommended_assignments_source="none",
            fallback_used=False,
            raw_lowest_energy_state=[],
            raw_state_feasible=False,
            best_feasible_state=None,
            qubo_details=detail,
        )

    # Precompute fast conflict lookup by slot for O(sep) exact energy deltas
    # slot_occupants[t] maps ac_idx active at minute t -> count (0 or 1)
    max_possible_sep = rwy.minimum_separation_min
    if rwy.separation_matrix:
        for row in rwy.separation_matrix.values():
            for sep_val in row.values():
                if sep_val > max_possible_sep:
                    max_possible_sep = sep_val

    rng = random.Random(seed)
    pen_a = problem.penalty_a
    pen_b = problem.penalty_b
    var_info = problem.variables
    linear_j = problem.linear_j
    ac_vars = problem.ac_vars

    best_raw_energy = float("inf")
    best_raw_state: list[int] | None = None

    best_feas_energy: float | None = None
    best_feas_state: list[int] | None = None
    best_feas_assignments: list[ScheduleAssignment] | None = None
    best_feas_validation = None

    def count_conflicts(
        ac_i: int,
        slot_t: int,
        occupants: dict[int, set[int]],
    ) -> int:
        c = 0
        ac_obj_i = aircraft[ac_i]
        lo = slot_t - max_possible_sep + 1
        hi = slot_t + max_possible_sep - 1
        for other_t in range(lo, hi + 1):
            occ = occupants.get(other_t)
            if not occ:
                continue
            for ac_j in occ:
                if ac_j == ac_i:
                    continue
                if _are_incompatible(ac_obj_i, slot_t, aircraft[ac_j], other_t, rwy):
                    c += 1
        return c

    # Scale initial temperature when adaptive penalties are large so annealing explores meaningfully
    effective_t0 = initial_temp if penalty_mode == "fixed" else max(initial_temp, pen_a * 0.6)
    effective_tf = final_temp

    for read_idx in range(num_reads):
        state = [0] * num_vars
        ac_count = [0] * n
        ac_active_slots: list[dict[int, int]] = [{} for _ in range(n)]  # ac -> {u: slot_t}
        occupants: dict[int, set[int]] = defaultdict(set)

        if read_idx % 2 == 0:
            # Random one-hot initialization over admissible slots (prefers earlier slots slightly on half)
            for i in range(n):
                vars_i = ac_vars[i]
                if read_idx == 0 and len(vars_i) > 1:
                    # First read: random among full admissible window with slight bias toward earlier slots
                    u = vars_i[min(len(vars_i) - 1, int(rng.triangular(0, len(vars_i) - 1, 0)))]
                else:
                    u = rng.choice(vars_i)
                state[u] = 1
                ac_count[i] = 1
                _, slot_t = var_info[u]
                ac_active_slots[i][u] = slot_t
                occupants[slot_t].add(i)
        else:
            # Pure random sparse binary initialization (samples unconstrained QUBO space)
            p_on = min(0.5, 1.0 / max(1, (num_vars / n)))
            for u in range(num_vars):
                if rng.random() < p_on:
                    state[u] = 1
                    i, slot_t = var_info[u]
                    ac_count[i] += 1
                    ac_active_slots[i][u] = slot_t
                    occupants[slot_t].add(i)

        cur_energy = compute_direct_energy(state, problem)
        read_best_energy = cur_energy
        read_best_state = list(state)

        # Geometric cooling schedule across sweeps_per_read
        temp = effective_t0
        steps_per_sweep = max(n, min(2 * n, 30))
        ratio = (effective_tf / effective_t0) ** (1.0 / max(1, sweeps_per_read - 1))

        for _sweep in range(sweeps_per_read):
            for _step in range(steps_per_sweep):
                move_roll = rng.random()
                if move_roll < 0.35 and n >= 2:
                    # Pairwise aircraft-slot swap move inside the exact QUBO energy space:
                    # avoids getting trapped behind high separation penalty barriers.
                    i, j = rng.sample(range(n), 2)
                    if ac_count[i] == 1 and ac_count[j] == 1:
                        u_i, t_i = next(iter(ac_active_slots[i].items()))
                        u_j, t_j = next(iter(ac_active_slots[j].items()))
                        new_u_i = problem.var_by_ac_slot[i].get(t_j)
                        new_u_j = problem.var_by_ac_slot[j].get(t_i)
                        if new_u_i is None or new_u_j is None or t_i == t_j:
                            continue
                        # Remove old positions temporarily to count exact separation delta
                        occupants[t_i].remove(i)
                        occupants[t_j].remove(j)
                        old_conf = count_conflicts(i, t_i, occupants) + count_conflicts(j, t_j, occupants)
                        if _are_incompatible(aircraft[i], t_i, aircraft[j], t_j, rwy):
                            old_conf += 1
                        new_conf = count_conflicts(i, t_j, occupants) + count_conflicts(j, t_i, occupants)
                        if _are_incompatible(aircraft[i], t_j, aircraft[j], t_i, rwy):
                            new_conf += 1
                        delta = (
                            (linear_j[new_u_i] + linear_j[new_u_j])
                            - (linear_j[u_i] + linear_j[u_j])
                            + pen_b * float(new_conf - old_conf)
                        )
                        if delta <= 0.0 or rng.random() < math.exp(-delta / max(temp, 1e-9)):
                            state[u_i] = 0
                            state[u_j] = 0
                            state[new_u_i] = 1
                            state[new_u_j] = 1
                            del ac_active_slots[i][u_i]
                            del ac_active_slots[j][u_j]
                            ac_active_slots[i][new_u_i] = t_j
                            ac_active_slots[j][new_u_j] = t_i
                            occupants[t_j].add(i)
                            occupants[t_i].add(j)
                            cur_energy += delta
                        else:
                            occupants[t_i].add(i)
                            occupants[t_j].add(j)
                    else:
                        continue
                elif move_roll < 0.75:
                    # Aircraft-slot move (stays inside the exact QUBO objective & constraint energy)
                    i = rng.randrange(n)
                    vars_i = ac_vars[i]
                    if ac_count[i] == 1 and len(vars_i) >= 2:
                        old_u, old_t = next(iter(ac_active_slots[i].items()))
                        # Mix local slot shifts (±1..±6 min) with global jumps for tighter packing
                        if rng.random() < 0.5:
                            target_t = old_t + rng.randint(-max(3, max_possible_sep * 2), max(3, max_possible_sep * 2))
                            new_u = problem.var_by_ac_slot[i].get(target_t)
                            if new_u is None:
                                new_u = rng.choice(vars_i)
                        else:
                            new_u = rng.choice(vars_i)
                        if new_u == old_u:
                            continue
                        _, new_t = var_info[new_u]
                        old_conf = count_conflicts(i, old_t, occupants)
                        new_conf = count_conflicts(i, new_t, occupants)
                        delta = (linear_j[new_u] - linear_j[old_u]) + pen_b * float(new_conf - old_conf)

                        if delta <= 0.0 or rng.random() < math.exp(-delta / max(temp, 1e-9)):
                            state[old_u] = 0
                            state[new_u] = 1
                            del ac_active_slots[i][old_u]
                            ac_active_slots[i][new_u] = new_t
                            occupants[old_t].remove(i)
                            occupants[new_t].add(i)
                            cur_energy += delta
                    else:
                        # Single-variable flip to repair 0-assignment or >1-assignment states
                        if ac_count[i] > 1:
                            u = rng.choice(list(ac_active_slots[i].keys()))
                        else:
                            u = rng.choice(vars_i)
                        ac_i, slot_t = var_info[u]
                        conf = count_conflicts(ac_i, slot_t, occupants)
                        if state[u] == 0:
                            delta = (
                                linear_j[u]
                                + pen_a * float(2 * ac_count[ac_i] - 1)
                                + pen_b * float(conf)
                            )
                        else:
                            delta = (
                                -linear_j[u]
                                + pen_a * float(3 - 2 * ac_count[ac_i])
                                - pen_b * float(conf)
                            )
                        if delta <= 0.0 or rng.random() < math.exp(-delta / max(temp, 1e-9)):
                            if state[u] == 0:
                                state[u] = 1
                                ac_count[ac_i] += 1
                                ac_active_slots[ac_i][u] = slot_t
                                occupants[slot_t].add(ac_i)
                            else:
                                state[u] = 0
                                ac_count[ac_i] -= 1
                                del ac_active_slots[ac_i][u]
                                occupants[slot_t].remove(ac_i)
                            cur_energy += delta
                else:
                    # Pure unconstrained single-variable binary flip
                    u = rng.randrange(num_vars)
                    ac_i, slot_t = var_info[u]
                    conf = count_conflicts(ac_i, slot_t, occupants)
                    if state[u] == 0:
                        delta = (
                            linear_j[u]
                            + pen_a * float(2 * ac_count[ac_i] - 1)
                            + pen_b * float(conf)
                        )
                    else:
                        delta = (
                            -linear_j[u]
                            + pen_a * float(3 - 2 * ac_count[ac_i])
                            - pen_b * float(conf)
                        )
                    if delta <= 0.0 or rng.random() < math.exp(-delta / max(temp, 1e-9)):
                        if state[u] == 0:
                            state[u] = 1
                            ac_count[ac_i] += 1
                            ac_active_slots[ac_i][u] = slot_t
                            occupants[slot_t].add(ac_i)
                        else:
                            state[u] = 0
                            ac_count[ac_i] -= 1
                            del ac_active_slots[ac_i][u]
                            occupants[slot_t].remove(ac_i)
                        cur_energy += delta

                if cur_energy < read_best_energy - 1e-9:
                    read_best_energy = cur_energy
                    read_best_state = list(state)

            temp = max(effective_tf, temp * ratio)

        # Recompute exact direct energy at end of read to eliminate any float drift
        exact_read_e = compute_direct_energy(read_best_state, problem)
        if exact_read_e < best_raw_energy:
            best_raw_energy = exact_read_e
            best_raw_state = list(read_best_state)

        # Independently check feasibility of this read's best bitstring
        r_assignments, r_unassigned, r_multi = _decode_raw_bitstring(read_best_state, problem)
        if not r_unassigned and not r_multi:
            r_val = check_feasibility(traffic_instance, r_assignments, rwy)
            if r_val.is_feasible and (best_feas_energy is None or exact_read_e < best_feas_energy):
                best_feas_energy = exact_read_e
                best_feas_state = list(read_best_state)
                best_feas_assignments = r_assignments
                best_feas_validation = r_val

        # Also check the final state of the read in case it reached feasibility
        if read_best_state != state:
            exact_final_e = compute_direct_energy(state, problem)
            if exact_final_e < best_raw_energy:
                best_raw_energy = exact_final_e
                best_raw_state = list(state)
            f_assignments, f_unassigned, f_multi = _decode_raw_bitstring(state, problem)
            if not f_unassigned and not f_multi:
                f_val = check_feasibility(traffic_instance, f_assignments, rwy)
                if f_val.is_feasible and (best_feas_energy is None or exact_final_e < best_feas_energy):
                    best_feas_energy = exact_final_e
                    best_feas_state = list(state)
                    best_feas_assignments = f_assignments
                    best_feas_validation = f_val

    runtime_ms = (time.perf_counter() - t0) * 1000.0

    # Decode & independently validate the raw lowest-energy state
    assert best_raw_state is not None
    raw_assignments, raw_unassigned, raw_multi = _decode_raw_bitstring(best_raw_state, problem)
    raw_validation = check_feasibility(traffic_instance, raw_assignments, rwy)
    raw_is_feasible = raw_validation.is_feasible and not raw_unassigned and not raw_multi

    # Determine which schedule is exposed as the primary `assignments`:
    # Prefer a feasible SA state when one was found by SA itself (never FCFS!),
    # while keeping `raw_lowest_energy_state` and `raw_state_feasible` strictly distinct.
    if raw_is_feasible:
        primary_assignments = raw_assignments
        primary_source = "raw"
        unscheduled_out: list[str] = []
        note = (
            f"Raw lowest-energy QUBO-SA state is feasible (energy {best_raw_energy:.3f}, "
            f"penalty_mode={penalty_mode}, A={problem.penalty_a:.1f}, B={problem.penalty_b:.1f})."
        )
    elif best_feas_assignments is not None:
        primary_assignments = best_feas_assignments
        primary_source = "best_feasible_sa"
        unscheduled_out = []
        note = (
            f"Raw lowest-energy QUBO-SA state was INFEASIBLE (energy {best_raw_energy:.3f}, "
            f"{raw_validation.total_violations} violation(s)). Displaying best feasible state "
            f"found independently by SA (energy {best_feas_energy:.3f}); no FCFS fallback used."
        )
    else:
        primary_assignments = raw_assignments
        primary_source = "none"
        unscheduled_out = raw_unassigned
        note = (
            f"QUBO-SA returned an INFEASIBLE lowest-energy state (energy {best_raw_energy:.3f}, "
            f"{raw_validation.total_violations} violation(s)) and found no feasible state across "
            f"{num_reads} reads. No fallback schedule substituted."
        )

    detail = QUBOStateDetail(
        num_variables=num_vars,
        penalty_mode="fixed" if penalty_mode == "fixed" else "adaptive",
        penalty_a=round(problem.penalty_a, 3),
        penalty_b=round(problem.penalty_b, 3),
        constant_offset=round(problem.constant_offset, 3),
        reference_bound_j=problem.reference_bound_j,
        raw_lowest_energy=round(best_raw_energy, 3),
        raw_lowest_energy_state=raw_assignments,
        raw_state_feasible=raw_is_feasible,
        raw_state_validation=raw_validation,
        raw_unassigned_aircraft=raw_unassigned,
        raw_multiply_assigned_aircraft=raw_multi,
        best_feasible_energy=round(best_feas_energy, 3) if best_feas_energy is not None else None,
        best_feasible_state=best_feas_assignments,
        best_feasible_validation=best_feas_validation,
        solver_backend="custom_classical_sa",
        fallback_used=False,
        num_reads=num_reads,
        sweeps_per_read=sweeps_per_read,
        initial_temp=round(effective_t0, 3),
        final_temp=round(effective_tf, 3),
        cooling_rate=cooling_rate,
    )

    return finalize_algorithm_result(
        algorithm="QUBO",
        strategy=f"qubo_{penalty_mode}_custom_classical_sa",
        display_name="QUBO (Classical SA)",
        traffic_instance=traffic_instance,
        priority_map=priority_map,
        assignments=primary_assignments,
        runtime_ms=runtime_ms,
        seed=seed,
        parameters={
            "penalty_mode": penalty_mode,
            "penalty_a": round(problem.penalty_a, 3),
            "penalty_b": round(problem.penalty_b, 3),
            "adaptive_margin": adaptive_margin if penalty_mode == "adaptive" else None,
            "num_variables": num_vars,
            "num_reads": num_reads,
            "sweeps_per_read": sweeps_per_read,
            "initial_temp": round(effective_t0, 3),
            "final_temp": round(effective_tf, 3),
            "cooling_rate": cooling_rate,
            "solver_backend": "custom_classical_sa",
            "seed": seed,
            "uses_priority_score": True,
        },
        unscheduled_aircraft=unscheduled_out,
        status_note=note,
        recommended_assignments_source=primary_source,
        fallback_used=False,
        raw_lowest_energy_state=raw_assignments,
        raw_state_feasible=raw_is_feasible,
        best_feasible_state=best_feas_assignments,
        qubo_details=detail,
    )
