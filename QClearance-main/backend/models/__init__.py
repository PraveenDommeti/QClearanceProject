"""Phase-I scenario-template models (S1-S6 operating conditions only).

IMPORTANT: A Phase-I ``Scenario`` represents an operating-condition template
(e.g. fog, heavy rain, declared emergency, runway unavailable) — NOT an
individual aircraft. Phase-II aircraft-level models live in
``backend.models.runway``.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class Scenario(BaseModel):
    """Operating-condition template S1-S6 (Phase-I catalog record)."""

    scenario_id: str = Field(..., min_length=1)
    name: str
    description: str
    risk: float = Field(..., ge=0.0, le=10.0)
    complexity: float = Field(..., ge=0.0, le=10.0)
    time_criticality: float = Field(..., ge=0.0, le=10.0)
    training_value: float = Field(..., ge=0.0, le=10.0)
    metadata: dict[str, Any] = Field(default_factory=dict)


class TriggeredRule(BaseModel):
    """Single activated fuzzy rule explanation."""

    rule_id: str
    consequent: str
    firing_strength: float = Field(..., ge=0.0, le=1.0)
    antecedents: dict[str, str]
    description: str = ""


class ScenarioFuzzyResult(BaseModel):
    """Phase-I fuzzy output for one S1-S6 operating-condition template."""

    scenario_id: str
    memberships: dict[str, dict[str, float]]
    triggered_rules: list[TriggeredRule]
    fuzzy_score: float = Field(..., ge=0.0, le=10.0)
    fuzzy_label: str


class ScenarioTOPSISResult(BaseModel):
    """Phase-I TOPSIS output for one S1-S6 operating-condition template."""

    scenario_id: str
    criterion_values: dict[str, float]
    normalized_values: dict[str, float]
    weighted_values: dict[str, float]
    distance_positive: float
    distance_negative: float
    closeness_score: float = Field(..., ge=0.0, le=1.0)
    rank: int = Field(..., ge=1)


class Phase1CombinedRow(BaseModel):
    """Joined Phase-I fuzzy + TOPSIS view over S1-S6 templates."""

    scenario_id: str
    name: str
    risk: float
    complexity: float
    time_criticality: float
    training_value: float
    fuzzy_score: float
    fuzzy_label: str
    topsis_score: float
    topsis_rank: int
    triggered_rules: list[TriggeredRule]


class Phase1PipelineResponse(BaseModel):
    """Full Phase-I pipeline output (operating-condition catalog only)."""

    scope_warning: str = (
        "Phase-I outputs describe S1-S6 operating-condition templates only, "
        "NOT individual aircraft priorities. Use /api/runway/* for aircraft sequencing."
    )
    scenarios: list[Scenario]
    fuzzy_results: list[ScenarioFuzzyResult]
    topsis_results: list[ScenarioTOPSISResult]
    combined: list[Phase1CombinedRow]
    topsis_weights: dict[str, float]
    jitter_seed: int | None = None
    disclaimer: str = "Synthetic research simulation data. Not operational ATC guidance."


class Phase1RunRequest(BaseModel):
    """Optional jitter configuration for Phase-I scenario catalog evaluation."""

    jitter: bool = False
    jitter_amplitude: float = Field(default=0.0, ge=0.0, le=3.0)
    seed: int = Field(default=42, ge=0)
    weights_override: dict[str, float] | None = None


class ScenarioGenerateRequest(BaseModel):
    jitter: bool = False
    jitter_amplitude: float = Field(default=0.5, ge=0.0, le=3.0)
    seed: int = Field(default=42, ge=0)


class ExperimentPlaceholder(BaseModel):
    """Placeholder kept for Phase-I backward compatibility."""

    experiment_id: str
    status: Literal["PLANNED", "ACTIVE"] = "ACTIVE"
    note: str = "Use /api/runway/experiments for Phase-II aircraft sequencing runs."
