"""QClearance FastAPI backend — Phase-I catalog + Phase-II aircraft sequencing API.

Run locally:
    uvicorn backend.app:app --reload --port 8000

Scope notice:
    Academic/research simulation decision-support prototype only.
    NOT an operational ATC system, certified safety system, or automatic
    aircraft-control system.
"""

from __future__ import annotations

import csv
import io
import json
from typing import Any

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware

from backend.models import (
    Phase1RunRequest,
    ScenarioGenerateRequest,
)
from backend.models.runway import (
    SCOPE_DISCLAIMER,
    CompareRequest,
    PriorityCalculateRequest,
    ReviewSubmitRequest,
    SingleAlgorithmRequest,
    TrafficGenerateRequest,
    TrafficInstance,
    TrafficValidateRequest,
    ValidateScheduleRequest,
)
from backend.modules.fuzzy_priority import evaluate_scenarios
from backend.modules.pipeline import run_phase1_pipeline
from backend.modules.runway.comparison import run_comparison, run_single_algorithm
from backend.modules.runway.config_loader import (
    load_aircraft_fuzzy_config,
    load_aircraft_priority_config,
    load_runway_defaults,
)
from backend.modules.runway.feasibility import check_feasibility
from backend.modules.runway.metrics import evaluate_schedule_metrics
from backend.modules.runway.priority_service import calculate_priorities, resolve_priority_config
from backend.modules.runway.review_service import get_review_state, submit_review
from backend.modules.runway.run_store import (
    export_experiment_csv,
    export_experiment_json,
    get_experiment,
    init_db,
    list_experiments,
    save_experiment,
)
from backend.modules.runway.traffic_generator import generate_traffic_instance
from backend.modules.scenario_generator import generate_scenarios
from backend.modules.topsis import rank_scenarios

app = FastAPI(
    title="QClearance Research Decision-Support API",
    version="2.0.0-phase2",
    description=SCOPE_DISCLAIMER,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "*",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()


# ---------------------------------------------------------------------------
# Health & Methodology
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": "2.0.0-phase2",
        "phase1": "S1-S6 operating-condition catalog active",
        "phase2": "Aircraft-level runway sequencing active (FCFS, Greedy, GA, QUBO-SA)",
        "solver_backend": "custom_classical_sa",
        "disclaimer": SCOPE_DISCLAIMER,
    }


@app.get("/api/methodology")
def methodology() -> dict[str, Any]:
    return {
        "title": "QClearance Airport Runway Sequencing Under Uncertainty",
        "scope": SCOPE_DISCLAIMER,
        "architecture_notes": {
            "phase1_scope": "S1-S6 operating-condition templates only (risk, complexity, time_criticality, training_value).",
            "phase2_scope": "Aircraft-level runway sequencing using fuel_urgency, weather_impact, delay_urgency, emergency_severity (training_value excluded).",
            "priority_combination": (
                "Default `topsis_only`: priority_score = topsis_score, priority_weight = 1 + 9 * priority_score; "
                "fuzzy inference retained as explanatory urgency output. Optional `blended` mode exposes alpha."
            ),
            "algorithm_independence": (
                "One immutable TrafficInstance + one PriorityConfig -> FCFS, Greedy, GA, and QUBO run independently -> "
                "single shared feasibility checker and common evaluator."
            ),
            "greedy_variants": "Two strategies supported: priority_first (default) and incremental_cost. Pass greedy_strategy='both' for 5-method paper-style comparison.",
            "qubo_solver": "Custom classical simulated annealing (NOT D-Wave Ocean or quantum hardware). Raw lowest-energy state and best feasible SA state are reported separately.",
            "runway_model": "Single runway, arrivals only, uniform symmetric separation by default (configurable synthetic separation_matrix supported).",
            "s6_behavior": "S6 marks the runway unavailable across the planning window and returns RUNWAY_UNAVAILABLE unless a reopening interval is configured.",
        },
        "disclaimer": SCOPE_DISCLAIMER,
    }


# ---------------------------------------------------------------------------
# Phase-I Preserved Endpoints (S1-S6 Operating-Condition Templates ONLY)
# ---------------------------------------------------------------------------

@app.get("/api/scenarios")
def get_phase1_scenarios() -> dict[str, Any]:
    scenarios = generate_scenarios(jitter=False)
    return {
        "scope_warning": "S1-S6 are operating-condition templates, NOT individual aircraft records.",
        "scenarios": [s.model_dump() for s in scenarios],
    }


@app.post("/api/scenarios/generate")
def post_generate_phase1_scenarios(req: ScenarioGenerateRequest) -> dict[str, Any]:
    scenarios = generate_scenarios(
        jitter=req.jitter,
        jitter_amplitude=req.jitter_amplitude,
        seed=req.seed,
    )
    return {
        "scope_warning": "S1-S6 are operating-condition templates, NOT individual aircraft records.",
        "jitter": req.jitter,
        "seed": req.seed,
        "scenarios": [s.model_dump() for s in scenarios],
    }


@app.post("/api/fuzzy/evaluate")
def post_phase1_fuzzy(req: ScenarioGenerateRequest = ScenarioGenerateRequest()) -> dict[str, Any]:
    scenarios = generate_scenarios(
        jitter=req.jitter,
        jitter_amplitude=req.jitter_amplitude,
        seed=req.seed,
    )
    results = evaluate_scenarios(scenarios)
    return {"fuzzy_results": [r.model_dump() for r in results]}


@app.post("/api/topsis/rank")
def post_phase1_topsis(req: Phase1RunRequest = Phase1RunRequest()) -> dict[str, Any]:
    scenarios = generate_scenarios(
        jitter=req.jitter,
        jitter_amplitude=req.jitter_amplitude,
        seed=req.seed,
    )
    try:
        results, weights = rank_scenarios(scenarios, weights_override=req.weights_override)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "weights": weights,
        "topsis_results": [r.model_dump() for r in results],
    }


@app.get("/api/phase1/results")
def get_phase1_results() -> dict[str, Any]:
    return run_phase1_pipeline().model_dump()


@app.post("/api/phase1/run")
def post_phase1_run(req: Phase1RunRequest) -> dict[str, Any]:
    try:
        return run_phase1_pipeline(
            jitter=req.jitter,
            jitter_amplitude=req.jitter_amplitude,
            seed=req.seed,
            weights_override=req.weights_override,
        ).model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/phase1/export.csv")
def get_phase1_export_csv() -> Response:
    res = run_phase1_pipeline()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["scenario_id", "name", "risk", "complexity", "time_criticality", "training_value", "fuzzy_score", "fuzzy_label", "topsis_score", "topsis_rank"])
    for row in res.combined:
        writer.writerow([
            row.scenario_id,
            row.name,
            row.risk,
            row.complexity,
            row.time_criticality,
            row.training_value,
            row.fuzzy_score,
            row.fuzzy_label,
            row.topsis_score,
            row.topsis_rank,
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="qclearance_phase1_scenarios.csv"'},
    )


@app.get("/api/phase1/export.json")
def get_phase1_export_json() -> Response:
    res = run_phase1_pipeline()
    return Response(
        content=json.dumps(res.model_dump(), indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="qclearance_phase1_scenarios.json"'},
    )


# ---------------------------------------------------------------------------
# Phase-II Aircraft-Level Runway Sequencing Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/runway/config")
def get_runway_config() -> dict[str, Any]:
    return {
        "defaults": load_runway_defaults(),
        "priority_config": load_aircraft_priority_config().model_dump(),
        "fuzzy_config": load_aircraft_fuzzy_config(),
        "disclaimer": SCOPE_DISCLAIMER,
    }


@app.get("/api/runway/algorithms")
def get_runway_algorithms() -> dict[str, Any]:
    defaults = load_runway_defaults()["algorithms"]
    return {
        "algorithms": [
            {
                "id": "FCFS",
                "name": "First-Come, First-Served",
                "strategies": ["strict_arrival_order"],
                "uses_priority_score": False,
                "parameters": defaults["fcfs"],
            },
            {
                "id": "GREEDY",
                "name": "Greedy Dispatcher",
                "strategies": ["priority_first", "incremental_cost"],
                "default_strategy": defaults["greedy"]["default_strategy"],
                "uses_priority_score": True,
                "parameters": defaults["greedy"],
            },
            {
                "id": "GA",
                "name": "Genetic Algorithm",
                "strategies": ["permutation_ox1_tournament"],
                "uses_priority_score": True,
                "parameters": defaults["ga"],
            },
            {
                "id": "QUBO",
                "name": "QUBO (Custom Classical SA)",
                "strategies": ["qubo_adaptive_custom_classical_sa", "qubo_fixed_custom_classical_sa"],
                "uses_priority_score": True,
                "solver_backend": "custom_classical_sa",
                "parameters": defaults["qubo"],
            },
        ],
        "note": (
            "Passing greedy_strategy='both' to /api/runway/sequencing/compare produces the "
            "5-method comparison (FCFS, Greedy priority-first, Greedy incremental-cost, GA, QUBO-SA)."
        ),
        "disclaimer": SCOPE_DISCLAIMER,
    }


@app.post("/api/runway/traffic/generate")
def post_generate_traffic(req: TrafficGenerateRequest) -> dict[str, Any]:
    try:
        instance = generate_traffic_instance(
            operating_scenario_id=req.operating_scenario_id,
            aircraft_count=req.aircraft_count,
            random_seed=req.random_seed,
            runway=req.runway,
            traffic_instance_id=req.traffic_instance_id,
        )
        return {
            "traffic_instance": instance.model_dump(),
            "runway_status": instance.runway_config.runway_status(),
            "disclaimer": SCOPE_DISCLAIMER,
        }
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/runway/traffic/validate")
def post_validate_traffic(req: TrafficValidateRequest) -> dict[str, Any]:
    instance = req.traffic_instance
    rwy = instance.runway_config
    open_slots = rwy.allowed_slots()
    min_needed = len(instance.aircraft)
    capacity_warning = None
    if rwy.runway_status() == "BLOCKED":
        capacity_warning = "Runway is completely closed across the planning horizon."
    elif len(open_slots) < min_needed:
        capacity_warning = (
            f"Only {len(open_slots)} open slot(s) available for {min_needed} aircraft."
        )
    return {
        "valid": True,
        "aircraft_count": len(instance.aircraft),
        "runway_status": rwy.runway_status(),
        "open_slot_count": len(open_slots),
        "capacity_warning": capacity_warning,
        "disclaimer": SCOPE_DISCLAIMER,
    }


@app.post("/api/runway/priority/calculate")
def post_calculate_priority(req: PriorityCalculateRequest) -> dict[str, Any]:
    try:
        p_cfg = resolve_priority_config(
            weights_override=req.weights_override,
            priority_mode=req.priority_mode,
            blend_alpha=req.blend_alpha,
            emergency_threshold=req.emergency_threshold,
        )
        results, _, used_cfg = calculate_priorities(req.traffic_instance, p_cfg)
        return {
            "traffic_instance_id": req.traffic_instance.traffic_instance_id,
            "priority_config": used_cfg.model_dump(),
            "priority_results": [r.model_dump() for r in results],
            "note": (
                "topsis_only mode: priority_score = topsis_score; fuzzy output is explanatory only."
                if used_cfg.priority_mode == "topsis_only"
                else f"blended mode (alpha={used_cfg.blend_alpha}): combines fuzzy/10 and TOPSIS; note potential double-counting."
            ),
            "disclaimer": SCOPE_DISCLAIMER,
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/runway/sequencing/compare")
def post_compare_sequencing(req: CompareRequest) -> dict[str, Any]:
    try:
        instance = TrafficInstance(
            traffic_instance_id=req.traffic_instance_id,
            operating_scenario_id=req.operating_scenario_id,
            runway_config=req.runway,
            aircraft=req.aircraft,
            random_seed=req.random_seed,
        )
        p_cfg = resolve_priority_config(
            weights_override=req.priority_weights,
            priority_mode=req.priority_mode,
            blend_alpha=req.blend_alpha,
            emergency_threshold=req.emergency_threshold,
        )
        record = run_comparison(instance, selection=req.algorithms, priority_config=p_cfg)
        if req.persist:
            save_experiment(record)
        return record.model_dump()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/runway/sequencing/validate")
def post_validate_schedule(req: ValidateScheduleRequest) -> dict[str, Any]:
    try:
        p_cfg = resolve_priority_config(
            weights_override=req.priority_weights,
            priority_mode=req.priority_mode,
            blend_alpha=req.blend_alpha,
            emergency_threshold=req.emergency_threshold,
        )
        _, priority_map, _ = calculate_priorities(req.traffic_instance, p_cfg)
        validation = check_feasibility(
            req.traffic_instance, req.assignments, req.traffic_instance.runway_config
        )
        metrics = evaluate_schedule_metrics(
            req.traffic_instance, priority_map, req.assignments, validation
        )
        return {
            "validation": validation.model_dump(),
            "metrics": metrics.model_dump(),
            "disclaimer": SCOPE_DISCLAIMER,
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/runway/sequencing/{algorithm}")
def post_single_algorithm(algorithm: str, req: SingleAlgorithmRequest) -> dict[str, Any]:
    try:
        instance = TrafficInstance(
            traffic_instance_id=req.traffic_instance_id,
            operating_scenario_id=req.operating_scenario_id,
            runway_config=req.runway,
            aircraft=req.aircraft,
            random_seed=req.random_seed,
        )
        p_cfg = resolve_priority_config(
            weights_override=req.priority_weights,
            priority_mode=req.priority_mode,
            blend_alpha=req.blend_alpha,
            emergency_threshold=req.emergency_threshold,
        )
        result, priority_results, used_cfg = run_single_algorithm(
            algorithm=algorithm,
            traffic_instance=instance,
            priority_config=p_cfg,
            strategy=req.strategy,
            params=req.params,
        )
        return {
            "traffic_instance_id": instance.traffic_instance_id,
            "priority_config": used_cfg.model_dump(),
            "priority_results": [r.model_dump() for r in priority_results],
            "result": result.model_dump(),
            "disclaimer": SCOPE_DISCLAIMER,
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/runway/experiments")
def get_experiments(limit: int = 100) -> dict[str, Any]:
    return {"experiments": list_experiments(limit=limit)}


@app.get("/api/runway/experiments/{run_id}")
def get_experiment_detail(run_id: str) -> dict[str, Any]:
    record = get_experiment(run_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Experiment run '{run_id}' not found.")
    return record.model_dump()


@app.get("/api/runway/experiments/{run_id}/export.csv")
def get_experiment_csv(run_id: str) -> Response:
    record = get_experiment(run_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Experiment run '{run_id}' not found.")
    return Response(
        content=export_experiment_csv(record),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="qclearance_{run_id}.csv"'},
    )


@app.get("/api/runway/experiments/{run_id}/export.json")
def get_experiment_json(run_id: str) -> Response:
    record = get_experiment(run_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Experiment run '{run_id}' not found.")
    return Response(
        content=export_experiment_json(record),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="qclearance_{run_id}.json"'},
    )


@app.post("/api/runway/experiments/{run_id}/review")
def post_experiment_review(run_id: str, payload: ReviewSubmitRequest) -> dict[str, Any]:
    try:
        review = submit_review(run_id, payload)
        return review.model_dump()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/runway/experiments/{run_id}/review")
def get_experiment_review(run_id: str) -> dict[str, Any]:
    try:
        return get_review_state(run_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
