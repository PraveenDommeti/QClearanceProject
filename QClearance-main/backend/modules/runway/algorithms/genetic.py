"""Permutation-based Genetic Algorithm runway sequencer.

Uses:
- Chromosome: permutation of aircraft IDs.
- Initial population: FCFS order, TOPSIS priority order, and seeded random permutations.
- Shared feasibility-preserving decoder (`schedule_decoder.decode_permutation`).
- Same weighted-delay objective as all priority-aware methods, with large penalty
  for infeasible candidates.
- Tournament selection, Order Crossover (OX1), swap mutation, and elitism.
- Tracks best feasible individual separately from lowest raw fitness candidate.
"""

from __future__ import annotations

import random
import time
from typing import Any

from backend.models.runway import (
    AlgorithmResult,
    PriorityResult,
    RunwayConfig,
    ScheduleAssignment,
    TrafficInstance,
)
from backend.modules.runway.algorithms.base import finalize_algorithm_result
from backend.modules.runway.config_loader import load_runway_defaults
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.schedule_decoder import decode_permutation


def _order_crossover(p1: list[str], p2: list[str], rng: random.Random) -> list[str]:
    n = len(p1)
    if n <= 2:
        return list(p1)
    a, b = sorted(rng.sample(range(n), 2))
    child: list[str | None] = [None] * n
    copied = set()
    for i in range(a, b + 1):
        child[i] = p1[i]
        copied.add(p1[i])
    fill = [gene for gene in p2 if gene not in copied]
    ptr = 0
    for i in range(n):
        if child[i] is None:
            child[i] = fill[ptr]
            ptr += 1
    return [g for g in child if g is not None]


def _swap_mutate(chrom: list[str], rng: random.Random) -> list[str]:
    out = list(chrom)
    if len(out) >= 2:
        i, j = rng.sample(range(len(out)), 2)
        out[i], out[j] = out[j], out[i]
    return out


def solve(
    traffic_instance: TrafficInstance,
    priority_map: dict[str, PriorityResult],
    runway_config: RunwayConfig | None = None,
    algorithm_config: dict[str, Any] | None = None,
) -> AlgorithmResult:
    defaults = load_runway_defaults()["algorithms"]["ga"]
    cfg = {**defaults, **(algorithm_config or {})}

    pop_size = max(4, int(cfg["population_size"]))
    generations = max(1, int(cfg["generations"]))
    crossover_rate = float(cfg["crossover_rate"])
    mutation_rate = float(cfg["mutation_rate"])
    tournament_size = max(2, min(pop_size, int(cfg["tournament_size"])))
    elitism_count = max(1, min(pop_size, int(cfg["elitism_count"])))
    infeasible_penalty = float(cfg["infeasible_penalty"])
    seed = int(cfg.get("seed", traffic_instance.random_seed))

    rwy = runway_config or traffic_instance.runway_config
    t0 = time.perf_counter()

    aircraft_by_id = {ac.aircraft_id: ac for ac in traffic_instance.aircraft}
    rng = random.Random(seed)
    n = len(traffic_instance.aircraft)

    # Seed initial population independently from traffic_instance & priority_map
    fcfs_seed = [
        ac.aircraft_id
        for ac in sorted(traffic_instance.aircraft, key=lambda a: (a.readiness_time_min, a.aircraft_id))
    ]
    priority_seed = [
        ac.aircraft_id
        for ac in sorted(
            traffic_instance.aircraft,
            key=lambda a: (-priority_map[a.aircraft_id].priority_score, a.readiness_time_min, a.aircraft_id),
        )
    ]

    population: list[list[str]] = [fcfs_seed]
    if priority_seed != fcfs_seed:
        population.append(priority_seed)
    while len(population) < pop_size:
        perm = list(fcfs_seed)
        rng.shuffle(perm)
        population.append(perm)

    eval_cache: dict[tuple[str, ...], tuple[float, bool, list[ScheduleAssignment], list[str]]] = {}

    def evaluate(chrom: list[str]) -> tuple[float, bool, list[ScheduleAssignment], list[str]]:
        key = tuple(chrom)
        cached = eval_cache.get(key)
        if cached is not None:
            return cached
        assignments, unscheduled = decode_permutation(chrom, aircraft_by_id, rwy)
        report = check_feasibility(traffic_instance, assignments, rwy)
        weighted_delay = sum(
            priority_map[a.aircraft_id].priority_weight * (a.landing_time_min - aircraft_by_id[a.aircraft_id].readiness_time_min)
            for a in assignments
            if a.aircraft_id in aircraft_by_id
        )
        fitness = weighted_delay + infeasible_penalty * float(report.total_violations + len(unscheduled))
        res = (fitness, report.is_feasible, assignments, unscheduled)
        eval_cache[key] = res
        return res

    best_raw_fitness = float("inf")
    best_raw_assignments: list[ScheduleAssignment] = []
    best_raw_unscheduled: list[str] = []

    best_feasible_fitness: float | None = None
    best_feasible_assignments: list[ScheduleAssignment] | None = None

    convergence: list[dict[str, float | int]] = []

    for gen in range(1, generations + 1):
        scored = [(chrom, evaluate(chrom)) for chrom in population]
        scored.sort(key=lambda item: item[1][0])

        gen_best_fit = scored[0][1][0]
        gen_mean_fit = sum(item[1][0] for item in scored) / len(scored)

        for _, (fit, feasible, assignments, unsched) in scored:
            if fit < best_raw_fitness:
                best_raw_fitness = fit
                best_raw_assignments = assignments
                best_raw_unscheduled = unsched
            if feasible and (best_feasible_fitness is None or fit < best_feasible_fitness):
                best_feasible_fitness = fit
                best_feasible_assignments = assignments

        convergence.append(
            {
                "generation": gen,
                "best_raw_fitness": round(gen_best_fit, 3),
                "best_feasible_fitness": round(best_feasible_fitness, 3) if best_feasible_fitness is not None else -1.0,
                "mean_fitness": round(gen_mean_fit, 3),
            }
        )

        # If runway is completely blocked or N == 1, no need to keep evolving
        if rwy.runway_status() == "BLOCKED" or n <= 1:
            break

        # Build next generation with elitism
        next_pop: list[list[str]] = [list(scored[i][0]) for i in range(elitism_count)]
        while len(next_pop) < pop_size:
            t1 = min(rng.sample(scored, tournament_size), key=lambda item: item[1][0])[0]
            t2 = min(rng.sample(scored, tournament_size), key=lambda item: item[1][0])[0]
            if rng.random() < crossover_rate:
                child = _order_crossover(t1, t2, rng)
            else:
                child = list(t1)
            if rng.random() < mutation_rate:
                child = _swap_mutate(child, rng)
            next_pop.append(child)
        population = next_pop

    runtime_ms = (time.perf_counter() - t0) * 1000.0

    # Return best feasible schedule if one was found; otherwise raw best (explicitly infeasible)
    chosen_assignments = best_feasible_assignments if best_feasible_assignments is not None else best_raw_assignments
    unscheduled_out = [] if best_feasible_assignments is not None else best_raw_unscheduled
    if rwy.runway_status() == "BLOCKED":
        note = "Runway is completely unavailable across the planning horizon."
    elif best_feasible_assignments is not None:
        note = (
            f"Best feasible GA schedule found across {len(convergence)} generation(s) "
            f"(weighted delay {best_feasible_fitness:.3f})."
        )
    else:
        note = (
            f"No feasible GA schedule found within {len(convergence)} generation(s); "
            f"returning lowest-penalty partial schedule."
        )

    return finalize_algorithm_result(
        algorithm="GA",
        strategy="permutation_ox1_tournament",
        display_name="Genetic Algorithm",
        traffic_instance=traffic_instance,
        priority_map=priority_map,
        assignments=chosen_assignments,
        runtime_ms=runtime_ms,
        seed=seed,
        parameters={
            "population_size": pop_size,
            "generations": generations,
            "crossover_rate": crossover_rate,
            "mutation_rate": mutation_rate,
            "selection_method": "tournament",
            "tournament_size": tournament_size,
            "elitism_count": elitism_count,
            "infeasible_penalty": infeasible_penalty,
            "seed": seed,
            "seeded_initial_chromosomes": ["fcfs", "priority_order"],
        },
        unscheduled_aircraft=unscheduled_out,
        status_note=note,
        recommended_assignments_source="raw" if best_feasible_assignments is not None else "none",
        convergence_history=convergence,
        ga_best_raw_fitness=round(best_raw_fitness, 3) if best_raw_fitness < float("inf") else None,
        ga_best_feasible_fitness=round(best_feasible_fitness, 3) if best_feasible_fitness is not None else None,
    )
