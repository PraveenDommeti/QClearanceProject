"""Independent multi-algorithm runner and policy-based comparison engine."""

from __future__ import annotations

import uuid
from typing import Any

from backend.models.runway import (
    AlgorithmResult,
    AlgorithmSelection,
    ExperimentRecord,
    PriorityConfig,
    Recommendation,
    TrafficInstance,
    utc_now_iso,
)
from backend.modules.runway.algorithms import fcfs, genetic, greedy, qubo_sa
from backend.modules.runway.config_loader import load_runway_defaults
from backend.modules.runway.priority_service import calculate_priorities, resolve_priority_config

TIE_BREAK_POLICY = (
    "Exclude all infeasible schedules. Choose lowest weighted_total_delay; "
    "tie-break by lowest emergency_delay_min (mean), lowest average_waiting_delay_min, "
    "lowest runtime_ms, then algorithm display name."
)


def select_recommendation(
    traffic_instance: TrafficInstance,
    algorithm_results: list[AlgorithmResult],
) -> Recommendation:
    runway_status = traffic_instance.runway_config.runway_status()
    ineligible: dict[str, str] = {}

    if runway_status == "BLOCKED":
        for res in algorithm_results:
            key = f"{res.algorithm}:{res.strategy}"
            ineligible[key] = "Runway is completely closed across the planning horizon."
        return Recommendation(
            status="RUNWAY_UNAVAILABLE",
            selected_algorithm=None,
            selected_strategy=None,
            reason=(
                "Runway is unavailable across the entire planning horizon. "
                "No ordinary landing schedule can be issued; configure a reopening interval to re-run."
            ),
            tie_break_policy=TIE_BREAK_POLICY,
            assignments=[],
            ineligible_reasons=ineligible,
        )

    eligible: list[AlgorithmResult] = []
    for res in algorithm_results:
        key = f"{res.algorithm}:{res.strategy}"
        if not res.validation.is_feasible or not res.metrics.feasible:
            err_preview = res.validation_errors[0] if res.validation_errors else "Hard constraint violation."
            ineligible[key] = (
                f"Infeasible ({res.metrics.constraint_violation_count} violation(s)): {err_preview}"
            )
        else:
            eligible.append(res)

    if not eligible:
        return Recommendation(
            status="NO_FEASIBLE_SCHEDULE",
            selected_algorithm=None,
            selected_strategy=None,
            reason=(
                "No evaluated algorithm produced a feasible schedule satisfying all hard "
                "constraints (assignment, readiness, horizon, closure, and separation)."
            ),
            tie_break_policy=TIE_BREAK_POLICY,
            assignments=[],
            ineligible_reasons=ineligible,
        )

    def sort_key(res: AlgorithmResult) -> tuple[float, float, float, float, str]:
        emerg = (
            res.metrics.emergency_delay_min
            if res.metrics.emergency_delay_min is not None
            else 0.0
        )
        return (
            res.metrics.weighted_total_delay,
            emerg,
            res.metrics.average_waiting_delay_min,
            res.runtime_ms,
            res.display_name,
        )

    eligible.sort(key=sort_key)
    winner = eligible[0]

    reason_parts = [
        f"Selected {winner.display_name} ({winner.strategy}) with lowest weighted_total_delay="
        f"{winner.metrics.weighted_total_delay:.3f}"
    ]
    if winner.metrics.emergency_delay_min is not None:
        reason_parts.append(f"emergency_delay_min={winner.metrics.emergency_delay_min:.3f}")
    reason_parts.append(
        f"average_waiting_delay_min={winner.metrics.average_waiting_delay_min:.3f}, "
        f"runtime_ms={winner.runtime_ms:.3f}."
    )
    if winner.recommended_assignments_source == "best_feasible_sa":
        reason_parts.append(
            "Note: QUBO raw lowest-energy state was infeasible; the retained best feasible SA state won."
        )

    return Recommendation(
        status="PENDING_REVIEW",
        selected_algorithm=winner.algorithm,
        selected_strategy=winner.strategy,
        reason=" ".join(reason_parts),
        tie_break_policy=TIE_BREAK_POLICY,
        assignments=winner.assignments,
        ineligible_reasons=ineligible,
    )


def run_single_algorithm(
    algorithm: str,
    traffic_instance: TrafficInstance,
    priority_config: PriorityConfig | None = None,
    strategy: str | None = None,
    params: dict[str, Any] | None = None,
) -> tuple[AlgorithmResult, list, PriorityConfig]:
    algo_key = algorithm.strip().upper()
    resolved_cfg = priority_config or resolve_priority_config()
    priority_results, priority_map, used_cfg = calculate_priorities(traffic_instance, resolved_cfg)
    # Create an immutable copy per call contract
    rwy_copy = traffic_instance.runway_config.model_copy(deep=True)
    cfg = dict(params or {})

    if algo_key == "FCFS":
        res = fcfs.solve(traffic_instance, priority_map, rwy_copy, cfg)
    elif algo_key == "GREEDY":
        if strategy:
            cfg["strategy"] = strategy
        res = greedy.solve(traffic_instance, priority_map, rwy_copy, cfg)
    elif algo_key == "GA":
        cfg.setdefault("seed", traffic_instance.random_seed)
        res = genetic.solve(traffic_instance, priority_map, rwy_copy, cfg)
    elif algo_key == "QUBO":
        cfg.setdefault("seed", traffic_instance.random_seed)
        res = qubo_sa.solve(traffic_instance, priority_map, rwy_copy, cfg)
    else:
        raise ValueError(f"Unsupported algorithm '{algorithm}'. Expected FCFS, GREEDY, GA, or QUBO.")

    return res, priority_results, used_cfg


def run_comparison(
    traffic_instance: TrafficInstance,
    selection: AlgorithmSelection | None = None,
    priority_config: PriorityConfig | None = None,
) -> ExperimentRecord:
    """Run all selected methods independently on ONE immutable common input."""
    defaults = load_runway_defaults()
    sel = selection or AlgorithmSelection()
    resolved_cfg = priority_config or resolve_priority_config()

    priority_results, priority_map, used_cfg = calculate_priorities(traffic_instance, resolved_cfg)
    algorithm_results: list[AlgorithmResult] = []

    # Each algorithm receives its own deep-copied RunwayConfig and never sees
    # another algorithm's output.
    if sel.fcfs:
        algorithm_results.append(
            fcfs.solve(
                traffic_instance.model_copy(deep=True),
                dict(priority_map),
                traffic_instance.runway_config.model_copy(deep=True),
                {},
            )
        )

    if sel.greedy:
        strategies = (
            ["priority_first", "incremental_cost"]
            if sel.greedy_strategy == "both"
            else [sel.greedy_strategy]
        )
        for strat in strategies:
            algorithm_results.append(
                greedy.solve(
                    traffic_instance.model_copy(deep=True),
                    dict(priority_map),
                    traffic_instance.runway_config.model_copy(deep=True),
                    {"strategy": strat},
                )
            )

    if sel.ga:
        ga_cfg = {"seed": traffic_instance.random_seed, **sel.ga_params}
        algorithm_results.append(
            genetic.solve(
                traffic_instance.model_copy(deep=True),
                dict(priority_map),
                traffic_instance.runway_config.model_copy(deep=True),
                ga_cfg,
            )
        )

    if sel.qubo:
        qubo_cfg = {"seed": traffic_instance.random_seed, **sel.qubo_params}
        algorithm_results.append(
            qubo_sa.solve(
                traffic_instance.model_copy(deep=True),
                dict(priority_map),
                traffic_instance.runway_config.model_copy(deep=True),
                qubo_cfg,
            )
        )

    recommendation = select_recommendation(traffic_instance, algorithm_results)
    run_id = f"run-{uuid.uuid4().hex[:12]}"

    return ExperimentRecord(
        run_id=run_id,
        traffic_instance_id=traffic_instance.traffic_instance_id,
        operating_scenario_id=traffic_instance.operating_scenario_id,
        random_seed=traffic_instance.random_seed,
        app_version=str(defaults.get("app_version", "2.0.0-phase2")),
        solver_version="custom-stdlib-v1 (FCFS, Greedy, OX1-GA, custom_classical_sa)",
        created_at=utc_now_iso(),
        runway_status=traffic_instance.runway_config.runway_status(),
        traffic_instance=traffic_instance,
        priority_config=used_cfg,
        priority_results=priority_results,
        algorithm_results=algorithm_results,
        recommendation=recommendation,
        review_status="PENDING_REVIEW",
    )
