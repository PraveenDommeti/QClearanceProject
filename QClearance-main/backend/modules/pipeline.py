"""Phase-I pipeline orchestration (S1-S6 operating-condition templates only)."""

from __future__ import annotations

from backend.models import Phase1PipelineResponse
from backend.modules.evaluation import combine_phase1_results
from backend.modules.fuzzy_priority import evaluate_scenarios
from backend.modules.scenario_generator import generate_scenarios
from backend.modules.topsis import rank_scenarios


def run_phase1_pipeline(
    jitter: bool = False,
    jitter_amplitude: float = 0.0,
    seed: int = 42,
    weights_override: dict[str, float] | None = None,
) -> Phase1PipelineResponse:
    scenarios = generate_scenarios(jitter=jitter, jitter_amplitude=jitter_amplitude, seed=seed)
    fuzzy_results = evaluate_scenarios(scenarios)
    topsis_results, used_weights = rank_scenarios(scenarios, weights_override=weights_override)
    combined = combine_phase1_results(scenarios, fuzzy_results, topsis_results)
    return Phase1PipelineResponse(
        scenarios=scenarios,
        fuzzy_results=fuzzy_results,
        topsis_results=topsis_results,
        combined=combined,
        topsis_weights=used_weights,
        jitter_seed=seed if jitter else None,
    )
