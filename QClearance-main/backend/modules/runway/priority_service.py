"""Unified aircraft priority calculation service.

Computes ONE immutable per-aircraft priority map for the traffic instance:
- Default mode (`topsis_only`):
    priority_score  = topsis_score in [0, 1]
    priority_weight = 1.0 + 9.0 * priority_score in [1, 10]
  Fuzzy urgency output (score, linguistic label, triggered rules) is retained
  as explanatory metadata and review indicator without double-counting.
- Optional mode (`blended`):
    priority_score  = alpha * (fuzzy_score / 10.0) + (1 - alpha) * topsis_score
    priority_weight = 1.0 + 9.0 * priority_score
  Explicitly configured with `blend_alpha`; note that shared criteria can
  double-count information so sensitivity analysis is advised.
"""

from __future__ import annotations

from backend.models.runway import (
    PriorityConfig,
    PriorityMode,
    PriorityResult,
    TrafficInstance,
)
from backend.modules.runway.aircraft_fuzzy import evaluate_aircraft_fuzzy
from backend.modules.runway.aircraft_topsis import rank_aircraft_topsis
from backend.modules.runway.config_loader import load_aircraft_priority_config


def resolve_priority_config(
    weights_override: dict[str, float] | None = None,
    priority_mode: PriorityMode | None = None,
    blend_alpha: float | None = None,
    emergency_threshold: float | None = None,
) -> PriorityConfig:
    base = load_aircraft_priority_config()
    criteria = [c.model_copy() for c in base.criteria]
    if weights_override:
        for c in criteria:
            if c.key in weights_override:
                c.weight = float(weights_override[c.key])
        extra = set(weights_override.keys()) - {c.key for c in criteria}
        if extra:
            raise ValueError(f"Unsupported aircraft priority criterion keys: {sorted(extra)}")
    return PriorityConfig(
        criteria=criteria,
        priority_mode=priority_mode or base.priority_mode,
        blend_alpha=base.blend_alpha if blend_alpha is None else float(blend_alpha),
        emergency_threshold=(
            base.emergency_threshold if emergency_threshold is None else float(emergency_threshold)
        ),
    )


def calculate_priorities(
    traffic_instance: TrafficInstance,
    priority_config: PriorityConfig | None = None,
) -> tuple[list[PriorityResult], dict[str, PriorityResult], PriorityConfig]:
    cfg = priority_config or resolve_priority_config()
    topsis_rows = rank_aircraft_topsis(traffic_instance.aircraft, cfg)
    topsis_by_id = {row["id"]: row for row in topsis_rows}

    results: list[PriorityResult] = []
    for ac in traffic_instance.aircraft:
        memberships, triggered_rules, fuzzy_score, fuzzy_label = evaluate_aircraft_fuzzy(ac)
        tp = topsis_by_id[ac.aircraft_id]
        topsis_score = float(tp["closeness_score"])

        if cfg.priority_mode == "blended":
            alpha = cfg.blend_alpha
            p_score = alpha * (fuzzy_score / 10.0) + (1.0 - alpha) * topsis_score
            used_alpha: float | None = alpha
        else:
            p_score = topsis_score
            used_alpha = None

        p_score = round(max(0.0, min(1.0, p_score)), 6)
        p_weight = round(1.0 + 9.0 * p_score, 6)

        results.append(
            PriorityResult(
                aircraft_id=ac.aircraft_id,
                aircraft_type=ac.aircraft_type,
                readiness_time_min=ac.readiness_time_min,
                raw_criteria={
                    "fuel_urgency": ac.fuel_urgency,
                    "weather_impact": ac.weather_impact,
                    "delay_urgency": ac.delay_urgency,
                    "emergency_severity": ac.emergency_severity,
                },
                memberships=memberships,
                fuzzy_score=fuzzy_score,
                fuzzy_label=fuzzy_label,
                triggered_rules=triggered_rules,
                topsis_normalized=tp["normalized_values"],
                topsis_weighted=tp["weighted_values"],
                topsis_distance_positive=tp["distance_positive"],
                topsis_distance_negative=tp["distance_negative"],
                topsis_score=topsis_score,
                topsis_rank=int(tp["rank"]),
                priority_mode=cfg.priority_mode,
                blend_alpha=used_alpha,
                priority_score=p_score,
                priority_weight=p_weight,
                is_emergency=ac.emergency_severity >= cfg.emergency_threshold,
            )
        )

    # Sort deterministically by TOPSIS rank (and priority_score tie-break)
    results.sort(key=lambda r: (r.topsis_rank, -r.priority_score, r.aircraft_id))
    priority_map = {r.aircraft_id: r for r in results}
    return results, priority_map, cfg
