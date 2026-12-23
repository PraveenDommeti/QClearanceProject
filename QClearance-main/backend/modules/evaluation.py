"""Phase-I evaluation joiner (scenario-level catalog only)."""

from __future__ import annotations

from backend.models import (
    Phase1CombinedRow,
    Scenario,
    ScenarioFuzzyResult,
    ScenarioTOPSISResult,
)


def combine_phase1_results(
    scenarios: list[Scenario],
    fuzzy_results: list[ScenarioFuzzyResult],
    topsis_results: list[ScenarioTOPSISResult],
) -> list[Phase1CombinedRow]:
    fuzzy_by_id = {r.scenario_id: r for r in fuzzy_results}
    topsis_by_id = {r.scenario_id: r for r in topsis_results}

    rows: list[Phase1CombinedRow] = []
    for sc in scenarios:
        fz = fuzzy_by_id[sc.scenario_id]
        tp = topsis_by_id[sc.scenario_id]
        rows.append(
            Phase1CombinedRow(
                scenario_id=sc.scenario_id,
                name=sc.name,
                risk=sc.risk,
                complexity=sc.complexity,
                time_criticality=sc.time_criticality,
                training_value=sc.training_value,
                fuzzy_score=fz.fuzzy_score,
                fuzzy_label=fz.fuzzy_label,
                topsis_score=tp.closeness_score,
                topsis_rank=tp.rank,
                triggered_rules=fz.triggered_rules,
            )
        )
    return sorted(rows, key=lambda r: r.topsis_rank)
